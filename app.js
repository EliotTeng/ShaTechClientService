const express = require('express');
const path = require('path');
const session = require('express-session');

const products = [
  {
    id: 'smart-home-starter',
    name: '智慧家庭入門組',
    description: '包含智慧中控、門窗感應器與兩顆智慧燈泡。',
    price: 3280,
  },
  {
    id: 'wifi-camera',
    name: '360° Wi-Fi 攝影機',
    description: '支援夜視、移動偵測與手機即時通知。',
    price: 1890,
  },
  {
    id: 'smart-plug',
    name: '智慧插座雙入組',
    description: '遠端控制電源並查看用電排程。',
    price: 990,
  },
];

function formatCurrency(amount) {
  return `NT$${amount.toLocaleString('en-US')}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function createInMemoryOrderStore() {
  const orders = [];
  let nextOrderNumber = 1001;

  return {
    create({ userId, items }) {
      const order = {
        id: `ORD-${nextOrderNumber++}`,
        userId,
        items: items.map(item => ({ ...item })),
        total: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
        status: '訂單已收到',
        createdAt: new Date().toISOString(),
      };
      orders.push(order);
      return order;
    },
    findByUser(userId) {
      return orders.filter(order => order.userId === userId);
    },
  };
}

function layout(title, content) {
  return `<!doctype html>
<html lang="zh-Hant">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title}｜ShaTech</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <style>
      body { background: #f4f7fb; color: #172033; }
      .navbar-brand img { border-radius: .65rem; object-fit: cover; }
      .product-card { height: 100%; border: 0; border-radius: 1rem; box-shadow: 0 .5rem 1.5rem rgba(28, 48, 85, .08); }
      .price { color: #176b57; font-size: 1.25rem; font-weight: 700; }
    </style>
  </head>
  <body>
    <nav class="navbar navbar-expand bg-white border-bottom">
      <div class="container py-2">
        <a class="navbar-brand fw-bold d-flex align-items-center gap-2" href="/products">
          <img src="/images/ShaTechLogo.jpg" width="42" height="42" alt="ShaTech Logo">
          ShaTech 商城
        </a>
        <div class="d-flex gap-2">
          <a class="btn btn-outline-primary" href="/products">商品</a>
          <a class="btn btn-outline-primary" href="/cart">購物車</a>
          <a class="btn btn-outline-secondary" href="/orders">訂單</a>
        </div>
      </div>
    </nav>
    <main class="container py-5">${content}</main>
  </body>
</html>`;
}

function renderProducts() {
  const cards = products.map(product => `
    <div class="col">
      <article class="card product-card">
        <div class="card-body d-flex flex-column p-4">
          <h2 class="h4">${product.name}</h2>
          <p class="text-secondary flex-grow-1">${product.description}</p>
          <p class="price">${formatCurrency(product.price)}</p>
          <form method="post" action="/cart/items">
            <input type="hidden" name="productId" value="${product.id}">
            <button class="btn btn-primary w-100" type="submit">加入購物車</button>
          </form>
        </div>
      </article>
    </div>
  `).join('');

  return layout('商品', `
    <div class="mb-4">
      <p class="text-uppercase text-primary fw-semibold mb-2">Product catalogue</p>
      <h1 class="display-6 fw-bold">挑選適合你的科技產品</h1>
      <p class="lead text-secondary">瀏覽商品、加入購物車並追蹤訂單進度。</p>
    </div>
    <div class="row row-cols-1 row-cols-md-3 g-4">${cards}</div>
  `);
}

function renderHome(user) {
  const accountActions = user ? `
    <p class="lead text-secondary">歡迎回來，${escapeHtml(user.displayName || 'ShaTech 會員')}。</p>
    <a class="btn btn-outline-primary btn-lg" href="/profile">會員資料</a>
    <a class="btn btn-outline-secondary btn-lg" href="/orders">查看訂單</a>
    <a class="btn btn-outline-danger btn-lg" href="/logout">登出</a>
  ` : `
    <p class="lead text-secondary">使用 Google 帳號登入後，即可送出訂單並查詢進度。</p>
    <a class="btn btn-outline-danger btn-lg" href="/auth/google">用 Google 登入</a>
  `;

  return layout('首頁', `
    <section class="bg-white rounded-4 shadow-sm p-5 text-center">
      <p class="text-primary fw-semibold">SHA TECH CLIENT SERVICE</p>
      <h1 class="display-5 fw-bold">峽客創意工坊</h1>
      <p class="lead text-secondary mb-4">從選購科技產品到查詢訂單，一站完成。</p>
      <div class="d-flex flex-wrap justify-content-center gap-2 mb-4">
        <a class="btn btn-primary btn-lg" href="/products">瀏覽商品</a>
        ${accountActions}
      </div>
    </section>
  `);
}

function getCartItems(cart = {}) {
  return Object.entries(cart).flatMap(([productId, quantity]) => {
    const product = products.find(candidate => candidate.id === productId);
    return product ? [{ ...product, quantity }] : [];
  });
}

function renderCart(cart) {
  const items = getCartItems(cart);
  if (items.length === 0) {
    return layout('購物車', `
      <div class="text-center bg-white rounded-4 p-5 shadow-sm">
        <h1 class="h2">購物車是空的</h1>
        <p class="text-secondary">先挑選一件適合你的商品吧。</p>
        <a class="btn btn-primary" href="/products">瀏覽商品</a>
      </div>
    `);
  }

  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const rows = items.map(item => `
    <li class="list-group-item d-flex justify-content-between align-items-center py-3">
      <div>
        <h2 class="h5 mb-1">${item.name}</h2>
        <span class="text-secondary">數量：${item.quantity}</span>
      </div>
      <strong>${formatCurrency(item.price * item.quantity)}</strong>
    </li>
  `).join('');

  return layout('購物車', `
    <div class="row justify-content-center">
      <div class="col-lg-8">
        <h1 class="mb-4">購物車</h1>
        <ul class="list-group shadow-sm mb-4">${rows}</ul>
        <div class="bg-white rounded-4 p-4 shadow-sm d-flex justify-content-between align-items-center">
          <div>
            <span class="text-secondary d-block">商品小計</span>
            <strong class="fs-3">${formatCurrency(total)}</strong>
          </div>
          <form method="post" action="/orders">
            <button class="btn btn-success btn-lg" type="submit">送出訂單</button>
          </form>
        </div>
      </div>
    </div>
  `);
}

function renderOrders(orders, query = '') {
  const normalizedQuery = query.trim().toUpperCase();
  const visibleOrders = normalizedQuery
    ? orders.filter(order => order.id === normalizedQuery)
    : orders;
  const rows = visibleOrders.map(order => `
    <tr>
      <td class="fw-semibold">${order.id}</td>
      <td>${formatCurrency(order.total)}</td>
      <td><span class="badge text-bg-info">${order.status}</span></td>
      <td>${new Date(order.createdAt).toLocaleDateString('zh-TW')}</td>
    </tr>
  `).join('');

  const result = rows || `
    <tr><td class="text-center text-secondary py-5" colspan="4">找不到符合的訂單</td></tr>
  `;

  return layout('訂單狀態', `
    <div class="d-flex flex-column flex-md-row justify-content-between gap-3 mb-4">
      <div>
        <h1 class="mb-2">訂單狀態</h1>
        <p class="text-secondary mb-0">輸入訂單編號，或查看你的所有訂單。</p>
      </div>
      <form class="d-flex align-items-start gap-2" method="get" action="/orders">
        <label class="visually-hidden" for="order-query">訂單編號</label>
        <input class="form-control" id="order-query" name="query" value="${escapeHtml(query)}" placeholder="例如 ORD-1001">
        <button class="btn btn-primary text-nowrap" type="submit">查詢狀態</button>
      </form>
    </div>
    <div class="table-responsive bg-white rounded-4 shadow-sm p-3">
      <table class="table align-middle mb-0">
        <thead><tr><th>訂單編號</th><th>金額</th><th>狀態</th><th>建立日期</th></tr></thead>
        <tbody>${result}</tbody>
      </table>
    </div>
  `);
}

function renderProfile(user) {
  const email = user.emails?.[0]?.value || '未提供';
  const photo = user.photos?.[0]?.value;
  return layout('會員資料', `
    <div class="row justify-content-center">
      <div class="col-lg-7">
        <div class="bg-white rounded-4 shadow-sm p-4 p-md-5">
          <div class="d-flex align-items-center gap-3 mb-4">
            ${photo ? `<img class="rounded-circle border" src="${escapeHtml(photo)}" width="80" height="80" alt="會員照片">` : ''}
            <div>
              <p class="text-primary fw-semibold mb-1">會員資料</p>
              <h1 class="h2 mb-0">${escapeHtml(user.displayName || 'ShaTech 會員')}</h1>
            </div>
          </div>
          <dl class="row mb-4">
            <dt class="col-sm-3">Email</dt><dd class="col-sm-9">${escapeHtml(email)}</dd>
            <dt class="col-sm-3">Google ID</dt><dd class="col-sm-9">${escapeHtml(user.id)}</dd>
          </dl>
          <div class="d-flex gap-2">
            <a class="btn btn-primary" href="/orders">查看訂單</a>
            <a class="btn btn-outline-danger" href="/logout">登出</a>
          </div>
        </div>
      </div>
    </div>
  `);
}

function requireSameOrigin(req, res, next) {
  const origin = req.get('origin');
  if (!origin) return next();

  try {
    const expectedOrigin = `${req.protocol}://${req.get('host')}`;
    if (new URL(origin).origin === expectedOrigin) return next();
  } catch {
    // Invalid origins are rejected below.
  }
  return res.status(403).send('不允許跨網站送出表單');
}

function createApp(options = {}) {
  const resolveUser = options.resolveUser || (req => req.user);
  const orderStore = options.orderStore || createInMemoryOrderStore();
  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  const sessionSecret = options.sessionSecret || process.env.SESSION_SECRET;
  if (isProduction && !sessionSecret) {
    throw new Error('SESSION_SECRET is required in production');
  }
  const app = express();
  if (isProduction) app.set('trust proxy', 1);
  app.use(express.static(path.join(__dirname, 'public')));
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());
  app.use(session({
    secret: sessionSecret || 'development-only-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: isProduction },
  }));
  if (options.passport) {
    app.use(options.passport.initialize());
    app.use(options.passport.session());
  }

  app.get('/', (req, res) => res.send(renderHome(resolveUser(req))));
  app.get('/products', (req, res) => res.send(renderProducts()));
  app.post('/cart/items', requireSameOrigin, (req, res) => {
    const product = products.find(candidate => candidate.id === req.body.productId);
    if (!product) return res.status(400).send('找不到指定商品');

    req.session.cart ||= {};
    req.session.cart[product.id] = (req.session.cart[product.id] || 0) + 1;
    return res.redirect(303, '/cart');
  });
  app.get('/cart', (req, res) => res.send(renderCart(req.session.cart)));
  app.post('/orders', requireSameOrigin, (req, res) => {
    const user = resolveUser(req);
    if (!user) return res.redirect(303, '/auth/google');

    const items = getCartItems(req.session.cart);
    if (items.length === 0) return res.redirect(303, '/cart');

    const order = orderStore.create({ userId: user.id, items });
    req.session.cart = {};
    return res.redirect(303, `/orders?query=${encodeURIComponent(order.id)}`);
  });
  app.get('/orders', (req, res) => {
    const user = resolveUser(req);
    if (!user) return res.redirect(303, '/auth/google');
    const query = typeof req.query.query === 'string' ? req.query.query : '';
    return res.send(renderOrders(orderStore.findByUser(user.id), query));
  });
  app.get('/profile', (req, res) => {
    const user = resolveUser(req);
    if (!user) return res.redirect(303, '/auth/google');
    return res.send(renderProfile(user));
  });

  return app;
}

module.exports = { createApp, products };
