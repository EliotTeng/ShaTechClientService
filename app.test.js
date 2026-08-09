const { afterEach, test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./app');
const { createAiSupport } = require('./ai-support');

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

test('a signed-in customer sees a profile menu in the top navigation', async () => {
  const baseUrl = await startServer({
    resolveUser: () => ({
      id: 'customer-123',
      displayName: '測試客戶',
      photos: [{ value: 'https://example.com/avatar.jpg' }],
    }),
  });

  const response = await fetch(`${baseUrl}/products`);
  const page = await response.text();

  assert.equal(response.status, 200);
  assert.match(page, /會員選單/);
  assert.match(page, /https:\/\/example\.com\/avatar\.jpg/);
  assert.match(page, /href="\/profile"/);
  assert.match(page, /action="\/logout"/);
});

test('the existing home page offers login and product browsing', async () => {
  const baseUrl = await startServer();

  const response = await fetch(baseUrl);
  const page = await response.text();

  assert.equal(response.status, 200);
  assert.match(page, /用 Google 登入/);
  assert.match(page, /瀏覽商品/);
});

test('a visitor can open the AI customer service chat', async () => {
  const baseUrl = await startServer();

  const response = await fetch(`${baseUrl}/support`);
  const page = await response.text();

  assert.equal(response.status, 200);
  assert.match(page, /AI 客戶服務/);
  assert.match(page, /placeholder="請輸入你的問題"/);
  assert.match(page, /\/api\/support\/chat/);
});

test('a visitor can have a multi-turn conversation with AI customer service', async () => {
  const baseUrl = await startServer({
    aiSupport: createAiSupport({
      client: {
        responses: {
          create: async request => ({
            output_text: `第 ${(request.input.length + 1) / 2} 次回覆：${request.input.at(-1).content}`,
          }),
        },
      },
    }),
  });
  const request = createBrowser(baseUrl);

  const firstResponse = await request('/api/support/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: '如何查看訂單？' }),
  });
  const secondResponse = await request('/api/support/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: '需要先登入嗎？' }),
  });

  assert.equal(firstResponse.status, 200);
  assert.deepEqual(await firstResponse.json(), { reply: '第 1 次回覆：如何查看訂單？' });
  assert.equal(secondResponse.status, 200);
  assert.deepEqual(await secondResponse.json(), { reply: '第 2 次回覆：需要先登入嗎？' });

  const conversationPage = await request('/support');
  const page = await conversationPage.text();
  assert.match(page, /如何查看訂單？/);
  assert.match(page, /第 2 次回覆：需要先登入嗎？/);
});

test('AI customer service limits repeated requests in one session', async () => {
  const baseUrl = await startServer({
    aiSupport: { reply: async () => '客服回覆' },
    supportRateLimit: { maxRequests: 1, windowMs: 60_000 },
  });
  const request = createBrowser(baseUrl);
  const options = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: '商品問題' }),
  };

  const firstResponse = await request('/api/support/chat', options);
  const secondResponse = await request('/api/support/chat', options);

  assert.equal(firstResponse.status, 200);
  assert.equal(secondResponse.status, 429);
  assert.deepEqual(await secondResponse.json(), { error: '提問次數過多，請稍後再試。' });
});

test('AI customer service also limits clients that discard their session cookie', async () => {
  const baseUrl = await startServer({
    aiSupport: { reply: async () => '客服回覆' },
    supportRateLimit: { maxRequests: 10, maxRequestsPerIp: 1, windowMs: 60_000 },
  });
  const options = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: '商品問題' }),
  };

  const firstResponse = await fetch(`${baseUrl}/api/support/chat`, options);
  const secondResponse = await fetch(`${baseUrl}/api/support/chat`, options);

  assert.equal(firstResponse.status, 200);
  assert.equal(secondResponse.status, 429);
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
  const expires = addResponse.headers.get('set-cookie').match(/Expires=([^;]+)/)[1];
  const sessionLifetimeSeconds = (new Date(expires) - new Date(addResponse.headers.get('date'))) / 1000;
  assert.ok(sessionLifetimeSeconds >= 604799 && sessionLifetimeSeconds <= 604801);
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

test('a customer can end their session from the profile menu', async () => {
  const baseUrl = await startServer();
  const request = createBrowser(baseUrl);
  await request('/cart/items', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'productId=smart-plug',
  });

  const response = await request('/logout', { method: 'POST' });

  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/products');
  assert.match(response.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970 00:00:00 GMT/);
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

test('an Azure HTTPS request can change the cart through the trusted proxy', async () => {
  const baseUrl = await startServer({
    environment: {
      WEBSITE_HOSTNAME: 'shop.example',
      SESSION_SECRET: 'azure-test-session-secret',
    },
  });

  const response = await fetch(`${baseUrl}/cart/items`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      origin: baseUrl.replace('http:', 'https:'),
      'x-forwarded-proto': 'https',
    },
    body: 'productId=smart-plug',
    redirect: 'manual',
  });

  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/cart');
  assert.match(response.headers.get('set-cookie'), /; Secure;/);
});
