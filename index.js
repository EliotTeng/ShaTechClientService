require('dotenv').config();
const express = require('express');
const path = require('path');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;

const app = express();
app.use(express.static(path.join(__dirname, 'public')));

app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'change-this-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false },
  })
);

app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((obj, done) => done(null, obj));

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.CLIENT_ID,
      clientSecret: process.env.CLIENT_SECRET,
      callbackURL: process.env.CALLBACK_URL || 'http://localhost:3000/auth/google/callback',
    },
    (accessToken, refreshToken, profile, done) => {
      // 這裡可以把 profile 存進資料庫
      return done(null, profile);
    }
  )
);

function ensureAuthenticated(req, res, next) {
  if (req.isAuthenticated()) {
    return next();
  }
  res.redirect('/');
}

function renderAtHome(isAuthed, user) {
  return `
    <!DOCTYPE html>
    <html lang="zh-Hant">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>峽客創意工坊</title>
      <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet" integrity="sha384-1Eq69E9DIOpH+e8OqLZQjSR7GJBy00Ah7spGPzFM9kziEGsFhBn61bsD8bVy12L+" crossorigin="anonymous">
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700&display=swap');
        :root {
          --brand-primary: #1a73e8;
          --brand-secondary: #12b886;
          --brand-accent: #f59f00;
          --brand-text: #0f172a;
          --brand-muted: #64748b;
          --brand-bg: #f1f5f9;
          --brand-surface: #ffffff;
        }
        body { font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif; color: var(--brand-text); background: linear-gradient(140deg, #f8fbff, #eaf2ff); }
        .navbar { background: var(--brand-surface) !important; }
        .navbar-brand { color: var(--brand-primary) !important; font-weight: 700; }
        .card { border: none; border-radius: 1rem; background: var(--brand-surface); }
        .hero-card { box-shadow: 0px 16px 40px rgba(26, 43, 83, 0.12); }
        .btn-primary { background: var(--brand-primary); border-color: var(--brand-primary); }
        .btn-primary:hover, .btn-primary:focus { background: #175fcc; border-color: #175fcc; }
        .btn-outline-primary { color: var(--brand-primary); border-color: var(--brand-primary); }
        .btn-outline-primary:hover { background: rgba(26, 115, 232, 0.1); }
      </style>
    </head>
    <body>
      <nav class="navbar navbar-expand-lg navbar-light bg-white shadow-sm mb-4">
        <div class="container">
          <a class="navbar-brand fw-bold d-flex align-items-center" href="/">
            <img src="/images/ShaTechLogo.jpg" width="120" height="200" class="me-2" alt="峽客創意工坊 Logo" />
            <br />
            峽客創意工坊
          </a>
          <div class="d-flex align-items-center">
            ${isAuthed ? `<a class="btn btn-outline-primary btn-sm me-2" href="/profile">儀表板</a><a class="btn btn-outline-secondary btn-sm" href="/logout">登出</a>` : ''}
          </div>
        </div>
      </nav>
      <div class="container py-5" style="min-height: 70vh;">
        <div class="row justify-content-center">
          <div class="col-12 col-lg-8">
            <div class="card hero-card p-4">
              <div class="card-body text-center">
                <h1 class="display-5 mb-3">峽客創意工坊</h1>
                <p class="lead text-secondary mb-4">使用 Google 帳號快速登入，進入會員專區查看個人資料與訂單。</p>
                ${isAuthed ? `
                  <div class="alert alert-success">歡迎回來，<strong>${user.displayName}</strong>！</div>
                  <div class="d-grid gap-2 d-sm-flex justify-content-sm-center">
                    <a class="btn btn-primary" href="/profile">前往儀表板</a>
                    <a class="btn btn-outline-primary" href="/orders">查看訂單</a>
                    <a class="btn btn-outline-danger" href="/logout">登出</a>
                  </div>
                ` : `
                  <a class="btn btn-danger btn-lg" href="/auth/google">用 Google 登入</a>
                `}
              </div>
            </div>
          </div>
        </div>
      </div>
      <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js" integrity="sha384-0eIz0uFjmHo1+zFOoP7kT0I8u4hkj3SkOZ8UxFrx7ehmTU9pikrW6Z4fZ7xQ1V8N" crossorigin="anonymous"></script>
    </body>
    </html>
  `;
}

app.get('/', (req, res) => {
  const isAuthed = req.isAuthenticated();
  res.send(renderAtHome(isAuthed, req.user));
});

app.get('/profile', ensureAuthenticated, (req, res) => {
  const user = req.user;
  return res.send(`
    <!DOCTYPE html>
    <html lang="zh-Hant">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>會員資料儀表板</title>
      <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet" integrity="sha384-1Eq69E9DIOpH+e8OqLZQjSR7GJBy00Ah7spGPzFM9kziEGsFhBn61bsD8bVy12L+" crossorigin="anonymous">
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700&display=swap');
        :root {
          --brand-primary: #1a73e8;
          --brand-secondary: #12b886;
          --brand-text: #0f172a;
          --brand-muted: #64748b;
          --brand-bg: #f1f5f9;
          --brand-surface: #ffffff;
        }
        body { font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif; color: var(--brand-text); background: linear-gradient(140deg, #f8fbff, #eaf2ff); }
        .card { border: none; border-radius: 1rem; background: var(--brand-surface); }
        .navbar-brand { color: var(--brand-primary) !important; }
        .btn-primary { background: var(--brand-primary); border-color: var(--brand-primary); }
      </style>
    </head>
    <body>
      <nav class="navbar navbar-expand-lg navbar-light bg-white shadow-sm">
        <div class="container">
          <a class="navbar-brand fw-bold d-flex align-items-center" href="/">
            <img src="/images/ShaTechLogo.jpg" width="36" height="36" class="me-2" alt="峽客創意工坊 Logo" onerror="this.onerror=null;this.src='https://via.placeholder.com/36x36.png?text=S';" />
            峽客創意工坊
          </a>
          <div class="d-flex">
            <a class="btn btn-outline-primary btn-sm me-2" href="/orders">訂單列表</a>
            <a class="btn btn-outline-danger btn-sm" href="/logout">登出</a>
          </div>
        </div>
      </nav>
      <div class="container py-5" style="min-height:70vh;">
        <div class="row justify-content-center">
          <div class="col-12 col-lg-8">
            <div class="card shadow-sm">
              <div class="card-body">
                <h1 class="card-title h3">會員資料儀表板</h1>
                <p class="text-muted">以下為你的 Google 帳號資料。</p>
                <dl class="row mb-3">
                  <dt class="col-sm-3">姓名</dt><dd class="col-sm-9">${user.displayName}</dd>
                  <dt class="col-sm-3">Email</dt><dd class="col-sm-9">${user.emails?.[0]?.value || '未提供'}</dd>
                  <dt class="col-sm-3">Google ID</dt><dd class="col-sm-9">${user.id}</dd>
                </dl>
                <div class="mb-3">
                  <img src="${user.photos?.[0]?.value || 'https://via.placeholder.com/100'}" alt="Avatar" class="rounded-circle border" width="100" height="100" />
                </div>
                <div class="d-flex gap-2 mb-3">
                  <a class="btn btn-outline-secondary" href="/">回首頁</a>
                  <a class="btn btn-primary" href="/orders">查看訂單</a>
                  <a class="btn btn-outline-danger" href="/logout">登出</a>
                </div>
                <div class="card border-secondary">
                  <div class="card-body p-2">
                    <pre class="small mb-0">${JSON.stringify(user, null, 2)}</pre>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js" integrity="sha384-0eIz0uFjmHo1+zFOoP7kT0I8u4hkj3SkOZ8UxFrx7ehmTU9pikrW6Z4fZ7xQ1V8N" crossorigin="anonymous"></script>
    </body>
    </html>
  `);
});

// 假設訂單資料
const orders = [
  { id: 'ORD-1001', amount: 1599, status: '已完成', createdAt: '2026-03-15' },
  { id: 'ORD-1002', amount: 299, status: '處理中', createdAt: '2026-03-24' },
  { id: 'ORD-1003', amount: 840, status: '已取消', createdAt: '2026-03-28' },
];

app.get('/orders', ensureAuthenticated, (req, res) => {
  return res.send(`
    <!DOCTYPE html>
    <html lang="zh-Hant">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>訂單列表</title>
      <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet" integrity="sha384-1Eq69E9DIOpH+e8OqLZQjSR7GJBy00Ah7spGPzFM9kziEGsFhBn61bsD8bVy12L+" crossorigin="anonymous">
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700&display=swap');
        :root {
          --brand-primary: #1a73e8;
          --brand-secondary: #12b886;
          --brand-text: #0f172a;
          --brand-muted: #64748b;
          --brand-bg: #f1f5f9;
          --brand-surface: #ffffff;
        }
        body { font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif; color: var(--brand-text); background: #f3f7ff; }
        .card { border: none; border-radius: 1rem; background: var(--brand-surface); }
        .navbar-brand { color: var(--brand-primary) !important; }
        .btn-primary { background: var(--brand-primary); border-color: var(--brand-primary); }
      </style>
    </head>
    <body>
      <nav class="navbar navbar-expand-lg navbar-light bg-white shadow-sm">
        <div class="container">
          <a class="navbar-brand fw-bold d-flex align-items-center" href="/">
            <img src="/images/ShaTechLogo.jpg" width="36" height="36" class="me-2" alt="峽客創意工坊 Logo" onerror="this.onerror=null;this.src='https://via.placeholder.com/36x36.png?text=S';" />
            峽客創意工坊
          </a>
          <div class="d-flex">
            <a class="btn btn-outline-primary btn-sm me-2" href="/profile">儀表板</a>
            <a class="btn btn-outline-danger btn-sm" href="/logout">登出</a>
          </div>
        </div>
      </nav>
      <div class="container py-5">
        <div class="card shadow-sm">
          <div class="card-body">
            <div class="d-flex justify-content-between align-items-center mb-4">
              <h1 class="h4 mb-0">訂單列表</h1>
              <a class="btn btn-primary" href="/profile">返回儀表板</a>
            </div>
            <div class="table-responsive">
              <table class="table table-striped align-middle">
                <thead class="table-light">
                  <tr>
                    <th>訂單編號</th>
                    <th>金額 (NT$)</th>
                    <th>狀態</th>
                    <th>建立日期</th>
                  </tr>
                </thead>
                <tbody>
                  ${orders
                    .map(order => `
                      <tr>
                        <td><strong>${order.id}</strong></td>
                        <td>${order.amount.toLocaleString()}</td>
                        <td>${order.status}</td>
                        <td>${order.createdAt}</td>
                      </tr>
                    `)
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js" integrity="sha384-0eIz0uFjmHo1+zFOoP7kT0I8u4hkj3SkOZ8UxFrx7ehmTU9pikrW6Z4fZ7xQ1V8N" crossorigin="anonymous"></script>
    </body>
    </html>
  `);
});

app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

app.get(
  '/auth/google/callback',
  passport.authenticate('google', { failureRedirect: '/' }),
  (req, res) => {
    res.redirect('/');
  }
);

app.get('/logout', (req, res, next) => {
  req.logout(err => {
    if (err) return next(err);
    res.redirect('/');
  });
});

const PORT = parseInt(process.env.PORT || '3000', 10);
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
