from flask import Flask, render_template, request, jsonify, session, redirect, url_for, flash
import joblib
import pandas as pd
import numpy as np
import json
import os
import sqlite3
from werkzeug.security import generate_password_hash, check_password_hash
from typing import Optional

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY') or os.urandom(24)

# --- Simple SQLite helpers for user registration ---
def get_db_connection() -> sqlite3.Connection:
    conn = sqlite3.connect('data/app.db', check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: Optional[str] = None):
    db_file = db_path or 'data/app.db'
    # Ensure data directory exists
    os.makedirs(os.path.dirname(db_file), exist_ok=True)
    conn = sqlite3.connect(db_file)
    c = conn.cursor()
    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    ''')
    c.execute('''
        CREATE TABLE IF NOT EXISTS predictions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            probability REAL NOT NULL,
            category TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(user_id) REFERENCES users(id)
        );
    ''')
    conn.commit()
    conn.close()


def create_user(name: str, email: str, password_hash: str):
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute('INSERT INTO users (name, email, password_hash) VALUES (?,?,?)', (name, email, password_hash))
    conn.commit()
    conn.close()


def get_user_by_email(email: str):
    conn = get_db_connection()
    user = conn.execute('SELECT * FROM users WHERE email = ?', (email,)).fetchone()
    conn.close()
    return user


def create_prediction(user_id: int, probability: float, category: str):
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute('INSERT INTO predictions (user_id, probability, category) VALUES (?,?,?)',
                (user_id, float(probability), category))
    conn.commit()
    conn.close()


def get_users_with_latest_prediction():
    """Return list of users with their latest prediction (if any)."""
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT u.id, u.name, u.email, u.created_at,
               p.probability, p.category, p.created_at as prediction_time
        FROM users u
        LEFT JOIN (
            SELECT * FROM predictions
            WHERE id IN (
                SELECT MAX(id) FROM predictions GROUP BY user_id
            )
        ) p ON u.id = p.user_id
        ORDER BY u.created_at DESC
    """)
    rows = cur.fetchall()
    conn.close()
    return rows

# Ensure DB exists early (helps when model loading is slow or fails)
try:
    init_db()
    print('SQLite DB ensured at import time (data/app.db)')
except Exception as e:
    print('init_db() failed at import time:', e)

# Model objects will be lazily loaded to avoid heavy startup cost
model = None
label_encoders = None
feature_info = None


def load_model_if_needed():
    global model, label_encoders, feature_info
    if model is not None:
        return
    try:
        model = joblib.load('models/stroke_prediction_model.pkl')
        label_encoders = joblib.load('models/label_encoders.pkl')
        with open('models/feature_info.json', 'r') as f:
            feature_info = json.load(f)
        print("Model and preprocessing objects loaded successfully (lazy load)!")
    except Exception as e:
        print(f"Error loading models lazily: {e}")
        model = None
        label_encoders = None
        feature_info = None

@app.route('/')
def home():
    # Require authentication to view main page
    if not session.get('user_id'):
        return redirect(url_for('login'))
    return render_template('index.html')


@app.route('/login', methods=['GET', 'POST'])
def login():
    error = None
    if request.method == 'POST':
        email = request.form.get('email', '').strip().lower()
        password = request.form.get('password', '')

        if not email or not password:
            error = 'Please enter email and password.'
        else:
            user = get_user_by_email(email)
            if not user:
                error = 'No account found with that email.'
            elif not check_password_hash(user['password_hash'], password):
                error = 'Incorrect password.'
            else:
                # Successful login
                session['user_id'] = user['id']
                session['user_name'] = user['name']
                return redirect(url_for('home'))

    return render_template('login.html', error=error)


@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('login'))

@app.route('/predict', methods=['POST'])
def predict():
    # Ensure model is loaded when prediction requested
    load_model_if_needed()
    if model is None:
        return jsonify({'error': 'Model not loaded or unavailable at this time'})

    try:
        # Get form data
        data = request.form.to_dict()
        
        # Prepare input data
        input_data = {}
        for feature in feature_info['feature_names']:
            if feature in feature_info['categorical_columns']:
                # Encode categorical features
                input_data[feature] = label_encoders[feature].transform([data[feature]])[0]
            else:
                # Convert numeric features
                input_data[feature] = float(data[feature])
        
        # Create DataFrame
        input_df = pd.DataFrame([input_data])
        
        # Make prediction
        prediction = model.predict(input_df)[0]
        probability = model.predict_proba(input_df)[0][1]
        
        # Map probability to UI category and save if user logged in
        category = map_probability_to_category(probability)

        user_id = session.get('user_id')
        if user_id:
            try:
                create_prediction(user_id, probability, category)
            except Exception as e:
                print('Failed to save prediction:', e)

        # Prepare response
        result = {
            'prediction': 'High Risk of Stroke' if prediction == 1 else 'Low Risk of Stroke',
            'probability': round(probability * 100, 2),
            'probability_raw': float(probability),
            'risk_level': category,
            'risk_category': category,
            'interpretation': get_interpretation(probability)
        }
        
        return jsonify(result)
    
    except Exception as e:
        return jsonify({'error': str(e)})

@app.route('/api/predict', methods=['POST'])
def api_predict():
    # Ensure model is loaded when prediction requested
    load_model_if_needed()
    if model is None:
        return jsonify({'error': 'Model not loaded or unavailable at this time'})
    
    try:
        data = request.get_json()
        
        # Prepare input data
        input_data = {}
        for feature in feature_info['feature_names']:
            if feature in feature_info['categorical_columns']:
                input_data[feature] = label_encoders[feature].transform([data[feature]])[0]
            else:
                input_data[feature] = float(data[feature])
        
        # Create DataFrame
        input_df = pd.DataFrame([input_data])
        
        # Make prediction
        prediction = model.predict(input_df)[0]
        probability = model.predict_proba(input_df)[0][1]
        category = map_probability_to_category(probability)

        return jsonify({
            'prediction': int(prediction),
            'probability': float(probability),
            'risk_level': category,
            'risk_category': category,
            'interpretation': get_interpretation(probability)
        })
    
    except Exception as e:
        return jsonify({'error': str(e)})

def get_interpretation(probability):
    """Provide interpretation based on probability"""
    if probability < 0.2:
        return "Very low risk. Maintain healthy lifestyle."
    elif probability < 0.4:
        return "Low risk. Regular health checkups recommended."
    elif probability < 0.6:
        return "Moderate risk. Consult healthcare provider."
    elif probability < 0.8:
        return "High risk. Immediate medical consultation advised."
    else:
        return "Very high risk. Urgent medical attention required."


def map_probability_to_category(probability: float) -> str:
    """Map probability (0..1) to a simple category for display: 'high','moderate','low'"""
    if probability >= 0.6:
        return 'high'
    elif probability >= 0.4:
        return 'moderate'
    else:
        return 'low'


@app.route('/register', methods=['GET', 'POST'])
def register():
    """Registration page - stores user into SQLite"""
    error = None
    success = None

    if request.method == 'POST':
        name = request.form.get('name', '').strip()
        email = request.form.get('email', '').strip().lower()
        password = request.form.get('password', '')
        confirm = request.form.get('confirm_password', '')

        # Basic validations
        if not name or not email or not password or not confirm:
            error = 'Please fill in all fields.'
        elif '@' not in email:
            error = 'Please enter a valid email address.'
        elif password != confirm:
            error = 'Passwords do not match.'
        elif len(password) < 8:
            error = 'Password must be at least 8 characters long.'
        else:
            # Check if user exists
            if get_user_by_email(email):
                error = 'An account with that email already exists.'
            else:
                # Hash password and save
                password_hash = generate_password_hash(password)
                try:
                    create_user(name, email, password_hash)
                    success = 'Registration successful. You can now log in.'
                except Exception as e:
                    error = 'Failed to create user: ' + str(e)

    return render_template('register.html', error=error, success=success)




@app.route('/users')
def users():
    # Only allow access to authenticated users
    if not session.get('user_id'):
        return redirect(url_for('login'))

    rows = get_users_with_latest_prediction()

    # Compute simple summary counts for UI badges
    total = len(rows)
    high_count = sum(1 for r in rows if r['category'] == 'high')
    moderate_count = sum(1 for r in rows if r['category'] == 'moderate')
    low_count = sum(1 for r in rows if r['category'] == 'low')

    # rows are sqlite3.Row objects; pass to template along with counts
    return render_template('users.html', users=rows, total_users=total, high_count=high_count, moderate_count=moderate_count, low_count=low_count)


@app.route('/api/users/<int:user_id>/predictions')
def user_predictions_api(user_id):
    """Return JSON with a user's prediction history (most recent first)."""
    # Basic access control: require authentication
    if not session.get('user_id'):
        return jsonify({'error': 'Unauthorized'}), 401

    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute('SELECT id, probability, category, created_at FROM predictions WHERE user_id = ? ORDER BY created_at DESC', (user_id,))
    rows = cur.fetchall()
    conn.close()

    preds = [
        {
            'id': r['id'],
            'probability': float(r['probability']),
            'category': r['category'],
            'created_at': r['created_at']
        }
        for r in rows
    ]

    return jsonify({'predictions': preds})


@app.route('/model_info')
def model_info():
    """Provide information about the trained model"""
    if feature_info is None:
        return jsonify({'error': 'Model info not available'})
    
    return jsonify({
        'features_used': feature_info['feature_names'],
        'model_type': 'XGBoost',
        'description': 'Stroke Risk Prediction Model'
    })

if __name__ == '__main__':
    # Create necessary directories
    os.makedirs('models', exist_ok=True)
    os.makedirs('data', exist_ok=True)
    os.makedirs('static', exist_ok=True)
    os.makedirs('templates', exist_ok=True)
    
    # Initialize SQLite DB (users table)
    try:
        init_db()
        print('SQLite DB initialized (data/app.db)')
    except Exception as e:
        print('Failed to initialize DB:', e)

    app.run(debug=True, host='0.0.0.0', port=8000)