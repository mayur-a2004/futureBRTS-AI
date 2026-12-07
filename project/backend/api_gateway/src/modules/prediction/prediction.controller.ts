import { Request, Response } from 'express';
import Prediction from './prediction.model';
import axios from 'axios';

export const predictionController = {
    // There is no prediction model behind this: the old code sent the topic to the Python worker as a
    // shell command (which never worked) and showed "100% accuracy". It now says plainly that it is not connected.
    generatePrediction: async (_req: Request | any, res: Response) => {
        res.status(501).json({ success: false, code: 'NOT_CONFIGURED', message: 'Prediction is not connected yet.' });
    },

    getHistory: async (req: Request | any, res: Response) => {
        try {
            const userId = req.user.id;
            const history = await Prediction.find({ userId }).sort({ timestamp: -1 }).limit(20);
            res.json({ success: true, history });
        } catch (err) {
            res.status(500).json({ success: false, error: "History retrieval failed" });
        }
    }
};
