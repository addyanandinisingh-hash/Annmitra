import {
  loginUser,
  registerUser,
} from '../services/auth.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  clearAuthCookie,
  setAuthCookie,
  signAuthToken,
} from '../utils/authToken.js';

export async function register(req, res) {
  const user = await registerUser(req.validated.body);
  const token = signAuthToken(user);

  setAuthCookie(res, token);

  return sendSuccess(
    res,
    { user },
    {
      statusCode: 201,
      message: 'User registered successfully',
    }
  );
}

export async function login(req, res) {
  const user = await loginUser(req.validated.body);
  const token = signAuthToken(user);

  setAuthCookie(res, token);

  return sendSuccess(
    res,
    { user },
    {
      statusCode: 200,
      message: 'Logged in successfully',
    }
  );
}

export async function logout(_req, res) {
  clearAuthCookie(res);

  return sendSuccess(res, null, {
    statusCode: 200,
    message: 'Logged out successfully',
  });
}

export async function me(req, res) {
  return sendSuccess(res, { user: req.user }, { statusCode: 200 });
}
