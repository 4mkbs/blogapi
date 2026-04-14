import Follow from "../models/followModel.js";
import User from "../models/userModel.js";

// POST /api/users/:id/follow — toggle follow
export const toggleFollow = async (req, res) => {
  try {
    const targetUserId = req.params.id;
    const currentUserId = req.user._id;

    if (targetUserId === currentUserId.toString()) {
      return res.status(400).json({ message: "Cannot follow yourself" });
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) return res.status(404).json({ message: "User not found" });

    const existing = await Follow.findOne({
      follower: currentUserId,
      following: targetUserId,
    });

    if (existing) {
      // Unfollow
      await existing.deleteOne();
      await User.findByIdAndUpdate(targetUserId, { $inc: { followersCount: -1 } });
      await User.findByIdAndUpdate(currentUserId, { $inc: { followingCount: -1 } });
      res.json({
        following: false,
        followersCount: Math.max(0, (targetUser.followersCount || 1) - 1),
      });
    } else {
      // Follow
      await Follow.create({ follower: currentUserId, following: targetUserId });
      await User.findByIdAndUpdate(targetUserId, { $inc: { followersCount: 1 } });
      await User.findByIdAndUpdate(currentUserId, { $inc: { followingCount: 1 } });
      res.json({
        following: true,
        followersCount: (targetUser.followersCount || 0) + 1,
      });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/users/:id/followers — list followers
export const getFollowers = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const [follows, total] = await Promise.all([
      Follow.find({ following: req.params.id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("follower", "name username avatar bio"),
      Follow.countDocuments({ following: req.params.id }),
    ]);

    const followers = follows.map((f) => f.follower);
    res.json({
      users: followers,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/users/:id/following — list following
export const getFollowing = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const [follows, total] = await Promise.all([
      Follow.find({ follower: req.params.id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("following", "name username avatar bio"),
      Follow.countDocuments({ follower: req.params.id }),
    ]);

    const following = follows.map((f) => f.following);
    res.json({
      users: following,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET /api/users/:id/follow/status — check if current user follows
export const getFollowStatus = async (req, res) => {
  try {
    if (!req.user) return res.json({ following: false });

    const existing = await Follow.findOne({
      follower: req.user._id,
      following: req.params.id,
    });

    res.json({ following: !!existing });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
