import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { app, cleanup, newUser } from './helpers.js';

afterAll(cleanup);

describe('auth', () => {
  it('registers a user and never returns the password hash', async () => {
    const { token, email } = await newUser('Saleh');
    expect(token).toBeTruthy();

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);
    expect(me.body.user.passwordHash).toBeUndefined();
  });

  it('rejects a second account with the same email', async () => {
    const { email } = await newUser();
    const res = await request(app).post('/api/auth/register').send({ name: 'Again', email, password: 'password123' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('EMAIL_TAKEN');
  });

  it('rejects invalid input', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'not-an-email', password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('INVALID_INPUT');
  });

  it('logs in with the right password only', async () => {
    const { email } = await newUser();
    const good = await request(app).post('/api/auth/login').send({ email, password: 'password123' });
    expect(good.status).toBe(200);
    expect(good.body.token).toBeTruthy();

    const bad = await request(app).post('/api/auth/login').send({ email, password: 'wrong-password' });
    expect(bad.status).toBe(401);
    expect(bad.body.error).toBe('INVALID_CREDENTIALS');
  });

  it('blocks protected routes without a valid token', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Authorization', 'Bearer fake')).status).toBe(401);
  });
});
