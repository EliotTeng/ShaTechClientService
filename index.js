require('dotenv').config();
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const { createApp } = require('./app');

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((user, done) => done(null, user));

const hasGoogleCredentials = Boolean(process.env.CLIENT_ID && process.env.CLIENT_SECRET);
if (hasGoogleCredentials) {
  passport.use(new GoogleStrategy(
    {
      clientID: process.env.CLIENT_ID,
      clientSecret: process.env.CLIENT_SECRET,
      callbackURL: process.env.CALLBACK_URL || 'http://localhost:3000/auth/google/callback',
    },
    (accessToken, refreshToken, profile, done) => done(null, profile)
  ));
}

const app = createApp({ passport });

if (hasGoogleCredentials) {
  app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
  app.get(
    '/auth/google/callback',
    passport.authenticate('google', { failureRedirect: '/products' }),
    (req, res) => res.redirect('/products')
  );
} else {
  app.get('/auth/google', (req, res) => {
    res.status(503).send('Google 登入尚未設定，請設定 CLIENT_ID 與 CLIENT_SECRET。');
  });
}

app.get('/logout', (req, res, next) => {
  req.logout(error => {
    if (error) return next(error);
    return res.redirect('/products');
  });
});

const port = Number.parseInt(process.env.PORT || '3000', 10);
app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
