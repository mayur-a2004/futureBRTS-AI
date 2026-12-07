import { Router } from 'express';
import mongoose from 'mongoose';
import Task from '../roadmap/task.model';
import { sendError, HttpError } from '../../shared/utils/sendError';
import { solveTask } from './taskSolution';
import { searchSketchfabModelsList } from '../minerva/minerva.service';

// Two helpers on one roadmap task (the caller's own task only):
//   POST /:id/solution  the worked answer from a named source, each step checked (taskSolution.ts)
//   GET  /:id/models3d  public 3D models from Sketchfab's open search for the task's words
// Nothing is filled in when nothing is found.

const router = Router();
const lastAsk = new Map<string, number>();

const myTask = async (req: any) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new HttpError(400, 'VALIDATION_FAILED', 'Bad task id.');
    const task: any = await Task.findOne({ _id: req.params.id, userId: req.user.id });
    if (!task) throw new HttpError(404, 'NOT_FOUND', 'Task not found.');
    return task;
};

router.post('/:id/solution', async (req: any, res) => {
    try {
        const task = await myTask(req);
        const now = Date.now();
        if ((lastAsk.get(String(req.user.id)) || 0) > now - 20_000) throw new HttpError(429, 'TOO_SOON', 'Please wait 20 seconds before asking for another answer.');
        lastAsk.set(String(req.user.id), now);
        let roadmapTitle = '';
        if (task.roadmapId) {
            const Roadmap = require('../roadmap/roadmap.model').default;
            const rm = await Roadmap.findOne({ _id: task.roadmapId, userId: req.user.id }).select('title').lean();
            roadmapTitle = rm?.title || '';
        }
        const solution = await solveTask({ title: task.title, description: task.description, roadmapTitle });
        await Task.updateOne({ _id: task._id, userId: req.user.id }, { $set: { solution } });
        return res.json({ success: true, solution });
    } catch (err) { return sendError(res, err, 'task-solution'); }
});

router.get('/:id/models3d', async (req: any, res) => {
    try {
        const task = await myTask(req);
        const list = await searchSketchfabModelsList(String(task.title || '').slice(0, 120));
        const models = (list || []).slice(0, 6).filter((m: any) => /^[a-f0-9]{32}$/i.test(String(m.uid || ''))).map((m: any) => ({
            uid: m.uid,
            name: m.name || '',
            author: m.user?.displayName || m.user?.username || '',
            viewerUrl: `https://sketchfab.com/3d-models/${m.uid}`,
            embedUrl: `https://sketchfab.com/models/${m.uid}/embed`,
            thumbnail: (m.thumbnails?.images || []).sort((a: any, b: any) => Math.abs((a.width || 0) - 400) - Math.abs((b.width || 0) - 400))[0]?.url || '',
        }));
        return res.json({ success: true, models, source: 'Sketchfab public search', message: models.length ? '' : 'No public 3D model was found for this task.' });
    } catch (err) { return sendError(res, err, 'task-models3d'); }
});

export default router;
