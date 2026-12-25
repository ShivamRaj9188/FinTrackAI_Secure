// Login
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('./User');
const { getEffectivePlan } = require('../middleware/planLimits');

// User login
const login = async (req, res) => {
  try {
    // Handle both nested and flat request formats
    let email, password;

    if (req.body.email && typeof req.body.email === 'object') {
      // Frontend is sending nested format: { email: { email: "...", password: "..." } }
      email = req.body.email.email;
      password = req.body.email.password;
    } else {
      // Normal format: { email: "...", password: "..." }
      email = req.body.email;
      password = req.body.password;
    }

    if (!email || !password) {
      return res.status(400).json({ message: 'Please provide email and password' });
    }

    // Find user by email
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    // Check if account is active
    if (user.status === 'Inactive') {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Please contact admin@fintrackai.com or support team to reactivate your account.'
      });
    }

    // Check if password is correct
    // Google-only accounts have no password
    const validPassword = user.password && await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    // Create login token with role for RBAC
    const { getJwtSecret } = require('../utils/secretHelper');
    const token = jwt.sign({
      id: user._id,
      userId: user._id,
      email: user.email,
      role: user.role || 'user'
    }, getJwtSecret(), {
      expiresIn: process.env.JWT_EXPIRE || '1d'
    });

    // Send success response
    res.json({
      success: true,
      message: 'Login successful!',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        plan: getEffectivePlan(user)
      }
    });

  } catch (error) {
    console.error('login error:', error);
    res.status(500).json({
      message: 'Error logging in'
    });
  }
};

module.exports = login;
