import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import seaborn as sns
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder, StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report, confusion_matrix, roc_auc_score, accuracy_score
from imblearn.over_sampling import SMOTE
import xgboost as xgb
import shap
import joblib
import json
import warnings
warnings.filterwarnings('ignore')

class StrokePredictor:
    def __init__(self):
        self.models = {}
        self.results = {}
        self.label_encoders = {}
        self.feature_names = []
        
    def load_and_clean_data(self, file_path):
        """Load and clean the stroke dataset"""
        print("Loading and cleaning data...")
        df = pd.read_csv(file_path)
        
        # Handle missing values in BMI
        df['bmi'] = df['bmi'].fillna(df['bmi'].median())
        
        # Remove unrealistic age values (likely months instead of years)
        df = df[df['age'] > 1]
        
        # Convert categorical variables
        categorical_cols = ['gender', 'ever_married', 'work_type', 'Residence_type', 'smoking_status']
        
        for col in categorical_cols:
            le = LabelEncoder()
            df[col] = le.fit_transform(df[col].astype(str))
            self.label_encoders[col] = le
        
        self.df = df
        print(f"Cleaned dataset shape: {df.shape}")
        return df
    
    def exploratory_data_analysis(self):
        """Perform comprehensive EDA"""
        print("\nPerforming Exploratory Data Analysis...")
        
        df = self.df
        fig, axes = plt.subplots(2, 3, figsize=(18, 12))
        
        # 1. Class distribution
        stroke_counts = df['stroke'].value_counts()
        axes[0,0].pie(stroke_counts.values, labels=['No Stroke', 'Stroke'], autopct='%1.1f%%', 
                      colors=['lightblue', 'salmon'])
        axes[0,0].set_title('Stroke Distribution (Class Imbalance)')
        
        # 2. Age distribution by stroke
        sns.histplot(data=df, x='age', hue='stroke', bins=30, ax=axes[0,1])
        axes[0,1].set_title('Age Distribution by Stroke Status')
        
        # 3. Average glucose level by stroke
        sns.boxplot(data=df, x='stroke', y='avg_glucose_level', ax=axes[0,2])
        axes[0,2].set_title('Glucose Level by Stroke Status')
        
        # 4. Hypertension and heart disease
        hypertension_stroke = pd.crosstab(df['hypertension'], df['stroke'])
        hypertension_stroke.plot(kind='bar', ax=axes[1,0])
        axes[1,0].set_title('Hypertension vs Stroke')
        axes[1,0].legend(['No Stroke', 'Stroke'])
        
        # 5. Heart disease
        heart_disease_stroke = pd.crosstab(df['heart_disease'], df['stroke'])
        heart_disease_stroke.plot(kind='bar', ax=axes[1,1])
        axes[1,1].set_title('Heart Disease vs Stroke')
        axes[1,1].legend(['No Stroke', 'Stroke'])
        
        # 6. Correlation heatmap
        numeric_cols = ['age', 'avg_glucose_level', 'bmi', 'hypertension', 'heart_disease', 'stroke']
        correlation_matrix = df[numeric_cols].corr()
        sns.heatmap(correlation_matrix, annot=True, cmap='coolwarm', ax=axes[1,2])
        axes[1,2].set_title('Correlation Matrix')
        
        plt.tight_layout()
        plt.savefig('static/eda_plots.png', dpi=300, bbox_inches='tight')
        plt.show()
        
        # Print statistics
        print(f"\nDataset Statistics:")
        print(f"Total samples: {len(df)}")
        print(f"Stroke cases: {df['stroke'].sum()} ({df['stroke'].mean()*100:.2f}%)")
        print(f"Average age: {df['age'].mean():.2f}")
        print(f"Average glucose level: {df['avg_glucose_level'].mean():.2f}")
        print(f"Average BMI: {df['bmi'].mean():.2f}")
    
    def prepare_data(self):
        """Prepare data for machine learning"""
        print("\nPreparing data for machine learning...")
        
        X = self.df.drop(['stroke', 'id'], axis=1)
        y = self.df['stroke']
        
        self.feature_names = X.columns.tolist()
        
        # Split the data
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=0.2, random_state=42, stratify=y
        )
        
        print(f"Training set: {X_train.shape}")
        print(f"Test set: {X_test.shape}")
        print(f"Stroke ratio in training: {y_train.mean():.3f}")
        
        # Handle class imbalance with SMOTE
        smote = SMOTE(random_state=42)
        X_train_resampled, y_train_resampled = smote.fit_resample(X_train, y_train)
        
        print(f"After SMOTE - Training set: {X_train_resampled.shape}")
        print(f"Stroke ratio after SMOTE: {y_train_resampled.mean():.3f}")
        
        self.X_train, self.X_test = X_train, X_test
        self.y_train, self.y_test = y_train, y_test
        self.X_train_resampled, self.y_train_resampled = X_train_resampled, y_train_resampled
        
        return X_train_resampled, X_test, y_train_resampled, y_test
    
    def train_models(self):
        """Train multiple machine learning models"""
        print("\nTraining machine learning models...")
        
        # Define models
        self.models = {
            'Logistic Regression': LogisticRegression(random_state=42, max_iter=1000),
            'Random Forest': RandomForestClassifier(random_state=42, n_estimators=100),
            'XGBoost': xgb.XGBClassifier(random_state=42, eval_metric='logloss')
        }
        
        # Train and evaluate each model
        for name, model in self.models.items():
            print(f"\nTraining {name}...")
            
            # Train on resampled data
            model.fit(self.X_train_resampled, self.y_train_resampled)
            
            # Predictions
            y_pred = model.predict(self.X_test)
            y_pred_proba = model.predict_proba(self.X_test)[:, 1]
            
            # Calculate metrics
            accuracy = accuracy_score(self.y_test, y_pred)
            precision = classification_report(self.y_test, y_pred, output_dict=True)['1']['precision']
            recall = classification_report(self.y_test, y_pred, output_dict=True)['1']['recall']
            f1 = classification_report(self.y_test, y_pred, output_dict=True)['1']['f1-score']
            auc_roc = roc_auc_score(self.y_test, y_pred_proba)
            
            self.results[name] = {
                'accuracy': accuracy,
                'precision': precision,
                'recall': recall,
                'f1_score': f1,
                'auc_roc': auc_roc,
                'model': model
            }
            
            print(f"{name} Results:")
            print(f"  Accuracy: {accuracy:.4f}")
            print(f"  Precision: {precision:.4f}")
            print(f"  Recall: {recall:.4f}")
            print(f"  F1-Score: {f1:.4f}")
            print(f"  AUC-ROC: {auc_roc:.4f}")
    
    def generate_shap_analysis(self):
        """Generate SHAP explainability plots"""
        print("\nGenerating SHAP explainability analysis...")
        
        # Use XGBoost for SHAP analysis
        best_model = self.results['XGBoost']['model']
        
        # Initialize SHAP explainer
        explainer = shap.TreeExplainer(best_model)
        shap_values = explainer.shap_values(self.X_test)
        
        # SHAP summary plot
        plt.figure(figsize=(10, 8))
        shap.summary_plot(shap_values, self.X_test, feature_names=self.feature_names, show=False)
        plt.title('SHAP Feature Importance - XGBoost')
        plt.tight_layout()
        plt.savefig('static/shap_summary.png', dpi=300, bbox_inches='tight')
        plt.show()
        
        # SHAP dependence plots for top features
        top_features = ['age', 'avg_glucose_level', 'bmi']
        for i, feature in enumerate(top_features):
            plt.figure(figsize=(10, 6))
            shap.dependence_plot(feature, shap_values, self.X_test, 
                               feature_names=self.feature_names, show=False)
            plt.title(f'SHAP Dependence Plot for {feature}')
            plt.tight_layout()
            plt.savefig(f'static/shap_dependence_{feature}.png', dpi=300, bbox_inches='tight')
            plt.show()
    
    def save_models(self):
        """Save trained models and preprocessing objects"""
        print("\nSaving models and preprocessing objects...")
        
        # Save the best model (XGBoost)
        best_model = self.results['XGBoost']['model']
        joblib.dump(best_model, 'models/stroke_prediction_model.pkl')
        
        # Save label encoders
        joblib.dump(self.label_encoders, 'models/label_encoders.pkl')
        
        # Save feature information
        feature_info = {
            'feature_names': self.feature_names,
            'categorical_columns': ['gender', 'ever_married', 'work_type', 'Residence_type', 'smoking_status'],
            'numeric_columns': ['age', 'hypertension', 'heart_disease', 'avg_glucose_level', 'bmi']
        }
        
        with open('models/feature_info.json', 'w') as f:
            json.dump(feature_info, f)
        
        # Save cleaned dataset
        self.df.to_csv('data/cleaned_stroke_dataset.csv', index=False)
        
        print("All models and objects saved successfully!")
    
    def run_complete_pipeline(self, file_path):
        """Run the complete ML pipeline"""
        self.load_and_clean_data(file_path)
        self.exploratory_data_analysis()
        self.prepare_data()
        self.train_models()
        self.generate_shap_analysis()
        self.save_models()
        
        # Print final results comparison
        print("\n" + "="*50)
        print("FINAL MODEL COMPARISON")
        print("="*50)
        for name, metrics in self.results.items():
            print(f"\n{name}:")
            print(f"  AUC-ROC: {metrics['auc_roc']:.4f}")
            print(f"  F1-Score: {metrics['f1_score']:.4f}")
            print(f"  Accuracy: {metrics['accuracy']:.4f}")

# Run the complete pipeline
if __name__ == "__main__":
    predictor = StrokePredictor()
    predictor.run_complete_pipeline('healthcare-dataset-stroke-data.csv')