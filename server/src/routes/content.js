import { Router } from "express";
import { Video, toVideo } from "../models/Video.js";
import { Team, toTeam } from "../models/Team.js";
import { Sport, toSport } from "../models/Sport.js";
import { authRequired } from "../middleware/auth.js";

const router = Router();

router.get("/videos", authRequired, async (_req, res, next) => {
  try {
    const videos = await Video.find();
    res.json(videos.map(toVideo));
  } catch (e) {
    next(e);
  }
});

router.get("/videos/:contentId", authRequired, async (req, res, next) => {
  try {
    let video = await Video.findOne({ contentId: req.params.contentId });
    if (!video) {
      const all = await Video.find();
      video = all.find((v) => v.contentId === req.params.contentId) || null;
    }
    if (!video) return res.status(404).json({ error: "Video not found" });
    res.json(toVideo(video));
  } catch (e) {
    next(e);
  }
});

router.get("/teams", authRequired, async (_req, res, next) => {
  try {
    const teams = await Team.find();
    res.json(teams.map(toTeam));
  } catch (e) {
    next(e);
  }
});

router.get("/sports", authRequired, async (_req, res, next) => {
  try {
    const sports = await Sport.find();
    res.json(sports.map(toSport));
  } catch (e) {
    next(e);
  }
});

export default router;
