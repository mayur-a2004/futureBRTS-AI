"""
ML Inference Service - Run ML models for predictions
"""

import os
import json
import asyncio
from typing import Dict, Any, List, Optional
from pathlib import Path

try:
    import joblib
except ImportError:
    joblib = None

try:
    import numpy as np
except ImportError:
    np = None

try:
    from sklearn.linear_model import LinearRegression
    from sklearn.ensemble import RandomForestRegressor
    from sklearn.preprocessing import StandardScaler
except ImportError:
    LinearRegression = None
    RandomForestRegressor = None
    StandardScaler = None

from config.settings import settings
try:
    from ml.irt import estimateAbilityEAP, selectNextItem, checkCATStoppingCriteria, IRTItem, IRTResponse
    from ml.sm2 import calculateSM2, getDueCards, getLearningStats, SM2Card, SM2Grade
    from ml.predictions import (
        linearRegressionForecast,
        predictChurnRisk,
        predictFundingProbability,
        predictFeatureImpact,
        ChurnFeatures,
        FundingFeatures,
        FeatureImpactFeatures,
    )
except ImportError:
    estimateAbilityEAP = None
    selectNextItem = None
    checkCATStoppingCriteria = None
    IRTItem = None
    IRTResponse = None
    calculateSM2 = None
    getDueCards = None
    getLearningStats = None
    SM2Card = None
    SM2Grade = None
    linearRegressionForecast = None
    predictChurnRisk = None
    predictFundingProbability = None
    predictFeatureImpact = None
    ChurnFeatures = None
    FundingFeatures = None
    FeatureImpactFeatures = None


class MLInference:
    """ML model inference service"""

    def __init__(self):
        self.model_dir = Path(settings.ML_MODEL_PATH)
        self.models = {}
        self.scalers = {}
        self._load_models()

    def _load_models(self):
        """Load pre-trained models"""
        if not self.model_dir.exists():
            return

        # Load any saved models
        for model_file in self.model_dir.glob("*.pkl"):
            try:
                model_name = model_file.stem
                self.models[model_name] = joblib.load(model_file)
            except Exception as e:
                print(f"Failed to load model {model_file}: {e}")

        for scaler_file in self.model_dir.glob("*_scaler.pkl"):
            try:
                scaler_name = scaler_file.stem.replace("_scaler", "")
                self.scalers[scaler_name] = joblib.load(scaler_file)
            except Exception as e:
                print(f"Failed to load scaler {scaler_file}: {e}")

    async def predict(
        self,
        model: str,
        inputs: Dict[str, Any],
        options: Dict[str, Any] = None,
    ) -> Dict[str, Any]:
        """
        Run model inference

        Args:
            model: Model name ('irt', 'sm2', 'revenue_forecast', 'churn_risk', 'funding_probability', 'feature_impact')
            inputs: Model-specific inputs
            options: Additional options

        Returns:
            Dict with predictions
        """
        options = options or {}

        try:
            if model == "irt":
                return await self._predict_irt(inputs, options)
            elif model == "sm2":
                return await self._predict_sm2(inputs, options)
            elif model == "revenue_forecast":
                return await self._predict_revenue(inputs, options)
            elif model == "churn_risk":
                return await self._predict_churn(inputs, options)
            elif model == "funding_probability":
                return await self._predict_funding(inputs, options)
            elif model == "feature_impact":
                return await self._predict_feature_impact(inputs, options)
            elif model in self.models:
                return await self._predict_custom(model, inputs, options)
            else:
                raise ValueError(f"Unknown model: {model}")

        except Exception as e:
            return {
                "predictions": None,
                "error": str(e),
            }

    async def _predict_irt(self, inputs: Dict, options: Dict) -> Dict[str, Any]:
        """IRT ability estimation"""
        responses_data = inputs.get("responses", [])
        items_data = inputs.get("items", [])

        if not responses_data or not items_data:
            raise ValueError("IRT requires responses and items")

        responses = [IRTResponse(**r) for r in responses_data]
        items = [IRTItem(**i) for i in items_data]

        # Estimate ability
        ability = estimateAbilityEAP(responses, items)

        # Select next item if requested
        next_item = None
        if options.get("select_next"):
            administered = [r.itemId for r in responses]
            available = [IRTItem(**i) for i in inputs.get("available_items", [])]
            next_item_obj = selectNextItem(ability, available, administered)
            if next_item_obj:
                next_item = {
                    "id": next_item_obj.id,
                    "a": next_item_obj.a,
                    "b": next_item_obj.b,
                    "c": next_item_obj.c,
                    "conceptId": next_item_obj.conceptId,
                    "subject": next_item_obj.subject,
                }

        # Check stopping criteria
        should_stop = False
        if options.get("check_stop"):
            stop_result = checkCATStoppingCriteria(
                ability,
                len(responses_data),
                options.get("min_items", 5),
                options.get("max_items", 30),
                options.get("target_se", 0.3),
            )
            should_stop = should_stop

        return {
            "predictions": {
                "ability": {
                    "theta": ability.theta,
                    "thetaSE": ability.thetaSE,
                    "masteryScore": ability.masteryScore,
                },
                "nextItem": next_item,
                "shouldStop": should_stop,
                "itemsAdministered": len(responses_data),
            }
        }

    async def _predict_sm2(self, inputs: Dict, options: Dict) -> Dict[str, Any]:
        """SM-2 spaced repetition"""
        card_data = inputs.get("card")
        grade = inputs.get("grade")

        if not card_data or not grade:
            raise ValueError("SM-2 requires card and grade")

        card = SM2Card(**card_data)
        result = calculateSM2(card, SM2Grade(grade))

        return {
            "predictions": {
                "card": {
                    "easinessFactor": result.easinessFactor,
                    "interval": result.interval,
                    "repetitions": result.repetitions,
                    "nextReview": result.nextReview.isoformat(),
                    "lastGrade": result.lastGrade,
                },
            }
        }

    async def _predict_revenue(self, inputs: Dict, options: Dict) -> Dict[str, Any]:
        """Revenue forecasting"""
        data = inputs.get("data", [])
        periods = options.get("periods", 12)

        if not data:
            raise ValueError("Revenue forecast requires historical data")

        result = linearRegressionForecast(data, periods)

        return {
            "predictions": result.predictions,
            "model": result.model,
            "accuracy": result.accuracy,
            "metadata": result.metadata,
        }

    async def _predict_churn(self, inputs: Dict, options: Dict) -> Dict[str, Any]:
        """Churn risk prediction"""
        features = ChurnFeatures(**inputs)
        result = predictChurnRisk(features)

        return {
            "predictions": {
                "userId": result.userId,
                "churnProbability": result.churnProbability,
                "riskLevel": result.riskLevel,
                "keyFactors": result.keyFactors,
                "recommendedActions": result.recommendedActions,
            }
        }

    async def _predict_funding(self, inputs: Dict, options: Dict) -> Dict[str, Any]:
        """Funding probability prediction"""
        features = FundingFeatures(**inputs)
        result = predictFundingProbability(features)

        return {
            "predictions": {
                "probability": result.probability,
                "suggestedRound": result.suggestedRound,
                "suggestedAmount": result.suggestedAmount,
                "valuationRange": result.valuationRange,
                "keyStrengths": result.keyStrengths,
                "keyRisks": result.keyRisks,
                "comparableCompanies": result.comparableCompanies,
            }
        }

    async def _predict_feature_impact(self, inputs: Dict, options: Dict) -> Dict[str, Any]:
        """Feature impact prediction"""
        features = FeatureImpactFeatures(**inputs)
        result = predictFeatureImpact(features)

        return {
            "predictions": {
                "featureName": result.featureName,
                "roi": result.roi,
                "paybackPeriodMonths": result.paybackPeriodMonths,
                "expectedMonthlyRevenue": result.expectedMonthlyRevenue,
                "npv": result.npv,
                "priorityScore": result.priorityScore,
                "recommendation": result.recommendation,
            }
        }

    async def _predict_custom(self, model: str, inputs: Dict, options: Dict) -> Dict[str, Any]:
        """Run custom loaded model"""
        if model not in self.models:
            raise ValueError(f"Model {model} not loaded")

        model_obj = self.models[model]
        scaler = self.scalers.get(model)

        # Prepare input features
        X = np.array([list(inputs.values())]).reshape(1, -1)

        if scaler:
            X = scaler.transform(X)

        # Predict
        if hasattr(model_obj, 'predict_proba'):
            predictions = model_obj.predict_proba(X)[0]
            predicted_class = model_obj.predict(X)[0]
            return {
                "predictions": {
                    "class": int(predicted_class),
                    "probabilities": predictions.tolist(),
                }
            }
        else:
            prediction = model_obj.predict(X)[0]
            return {
                "predictions": {
                    "value": float(prediction),
                }
            }

    def save_model(self, name: str, model: Any, scaler: Any = None):
        """Save model to disk"""
        self.model_dir.mkdir(parents=True, exist_ok=True)

        model_path = self.model_dir / f"{name}.pkl"
        joblib.dump(model, model_path)
        self.models[name] = model

        if scaler:
            scaler_path = self.model_dir / f"{name}_scaler.pkl"
            joblib.dump(scaler, scaler_path)
            self.scalers[name] = scaler

    def list_models(self) -> List[str]:
        """List available models"""
        return list(self.models.keys()) + ["irt", "sm2", "revenue_forecast", "churn_risk", "funding_probability", "feature_impact"]


# Convenience function
async def ml_predict(
    model: str,
    inputs: Dict[str, Any],
    options: Dict[str, Any] = None,
) -> Dict[str, Any]:
    inference = MLInference()
    return await inference.predict(model, inputs, options)