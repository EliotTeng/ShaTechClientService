const { afterEach, test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./app');

const servers = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      server => new Promise((resolve, reject) => {
        server.close(error => (error ? reject(error) : resolve()));
      })
    )
  );
});

async function startServer(options = {}) {
  const server = createApp(options).listen(0);
  servers.push(server);
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  return `http://127.0.0.1:${port}`;
}

function createBrowser(baseUrl) {
  let cookie = '';

  return async (pathname, options = {}) => {
    const headers = new Headers(options.headers);
    if (cookie) headers.set('cookie', cookie);
    const response = await fetch(`${baseUrl}${pathname}`, {
      ...options,
      headers,
      redirect: 'manual',
    });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';', 1)[0];
    return response;
  };
}

test('a visitor can browse the product catalogue', async () => {
  const baseUrl = await startServer();

  const response = await fetch(`${baseUrl}/products`);
  const page = await response.text();

  assert.equal(response.status, 200);
  assert.match(page, /智慧家庭入門組/);
  assert.match(page, /NT\$3,280/);
  assert.match(page, /加入購物車/);
});

test('the existing home page offers login and product browsing', async () => {
  const baseUrl = await startServer();

  const response = await fetch(baseUrl);
  const page = await response.text();

  assert.equal(response.status, 200);
  assert.match(page, /用 Google 登入/);
  assert.match(page, /瀏覽商品/);
});

test('a visitor can add a product to their cart', async () => {
  const baseUrl = await startServer();
  const request = createBrowser(baseUrl);

  const addResponse = await request('/cart/items', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'productId=smart-home-starter',
  });
  const cartResponse = await request('/cart');
  const page = await cartResponse.text();

  assert.equal(addResponse.status, 303);
  assert.equal(addResponse.headers.get('location'), '/cart');
  assert.equal(cartResponse.status, 200);
  assert.match(page, /智慧家庭入門組/);
  assert.match(page, /數量：1/);
  assert.match(page, /商品小計[^]*NT\$3,280/);
});

test('a signed-in customer can submit a cart and query the order status', async () => {
  const baseUrl = await startServer({
    resolveUser: () => ({ id: 'customer-123', displayName: '測試客戶' }),
  });
  const request = createBrowser(baseUrl);
  await request('/cart/items', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'productId=smart-home-starter',
  });

  const submitResponse = await request('/orders', { method: 'POST' });
  const location = submitResponse.headers.get('location');
  const orderNumber = new URL(location, baseUrl).searchParams.get('query');
  const ordersResponse = await request(`/orders?query=${encodeURIComponent(orderNumber)}`);
  const page = await ordersResponse.text();

  assert.equal(submitResponse.status, 303);
  assert.match(orderNumber, /^ORD-\d{4}$/);
  assert.equal(ordersResponse.status, 200);
  assert.match(page, new RegExp(orderNumber));
  assert.match(page, /NT\$3,280/);
  assert.match(page, /訂單已收到/);

  const partialQueryResponse = await request('/orders?query=ORD-1');
  assert.match(await partialQueryResponse.text(), /找不到符合的訂單/);
});

test('a signed-in customer can still view their profile', async () => {
  const baseUrl = await startServer({
    resolveUser: () => ({
      id: 'customer-123',
      displayName: '測試客戶',
      emails: [{ value: 'customer@example.com' }],
    }),
  });

  const response = await fetch(`${baseUrl}/profile`);
  const page = await response.text();

  assert.equal(response.status, 200);
  assert.match(page, /測試客戶/);
  assert.match(page, /customer@example\.com/);
});

test('a visitor is sent to Google login before viewing orders', async () => {
  const baseUrl = await startServer();

  const response = await fetch(`${baseUrl}/orders`, { redirect: 'manual' });

  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/auth/google');
});

test('a visitor is sent to Google login before submitting an order', async () => {
  const baseUrl = await startServer();

  const response = await fetch(`${baseUrl}/orders`, {
    method: 'POST',
    redirect: 'manual',
  });

  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/auth/google');
});

test('a customer cannot query another customer order', async () => {
  const baseUrl = await startServer({
    resolveUser: req => ({ id: req.get('x-customer-id') }),
  });
  const request = createBrowser(baseUrl);
  await request('/cart/items', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'productId=smart-plug',
  });
  const submitResponse = await request('/orders', {
    method: 'POST',
    headers: { 'x-customer-id': 'customer-a' },
  });
  const orderNumber = new URL(submitResponse.headers.get('location'), baseUrl).searchParams.get('query');

  const response = await request(`/orders?query=${orderNumber}`, {
    headers: { 'x-customer-id': 'customer-b' },
  });
  const page = await response.text();

  assert.equal(response.status, 200);
  assert.match(page, /找不到符合的訂單/);
});

test('a cross-site request cannot change the cart', async () => {
  const baseUrl = await startServer();

  const response = await fetch(`${baseUrl}/cart/items`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      origin: 'https://attacker.example',
    },
    body: 'productId=smart-plug',
    redirect: 'manual',
  });

  assert.equal(response.status, 403);
});
