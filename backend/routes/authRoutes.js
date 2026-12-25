const express = require('express');
const router = express.Router();
const passport = require('passport');
const jwt = require('jsonwebtoken');
const { getFrontendUrl } = require('../services/googleOAuthService');
const { getEffectivePlan } = require('../middleware/planLimits');

// Google Auth Routes
router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

router.get('/google/callback',
  passport.authenticate('google', { failureRedirect: '/login', session: false }),
  (req, res) => {
    const frontendUrl = getFrontendUrl();

    // Check if account is active
    if (req.user.status === 'Inactive') {
      return res.redirect(`${frontendUrl}/login?error=deactivated`);
    }

    // Generate JWT token
    const { getJwtSecret } = require('../utils/secretHelper');
    const token = jwt.sign(
      { id: req.user._id, email: req.user.email },
      getJwtSecret(),
      { expiresIn: '7d' }
    );

    // Include additional user info if available
    const userInfo = {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role || 'user',
      plan: getEffectivePlan(req.user),
      isVerified: req.user.isVerified || false
    };

    // Render deployment redirect handling
    const redirectUrl = `${frontendUrl}/auth/success?token=${token}&user=${encodeURIComponent(JSON.stringify(userInfo))}`;
    res.redirect(redirectUrl);
  }
);

module.exports = router;
