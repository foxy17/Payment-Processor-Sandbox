import { Router } from 'express';
import { createUserSchema, loginUserSchema } from '../../domain/entities/user';
import { validateBody } from '../middleware/validateBody';
import { ApplicationHandlers } from '../../application';

const router = Router();
const handlers = new ApplicationHandlers();

router.post('/register', validateBody(createUserSchema), async (req, res, next) => {
  try {
    const { name, password } = req.body;
    
    const result = await handlers.auth.registerUser({ name, password });
    
    res.status(201).json(result);
  } catch (error) {
    if (error instanceof Error && error.message === 'User already exists') {
      res.status(409).json({ error: error.message });
      return;
    }
    next(error);
  }
});

router.post('/login', validateBody(loginUserSchema), async (req, res, next) => {
  try {
    const { name, password } = req.body;
    
    const result = await handlers.auth.loginUser({ name, password });
    
    res.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === 'Invalid credentials') {
      res.status(401).json({ error: error.message });
      return;
    }
    next(error);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    
    const result = await handlers.auth.refreshToken({ refreshToken });
    
    res.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === 'Refresh token required') {
      res.status(400).json({ error: error.message });
      return;
    }
    res.status(401).json({ error: 'Invalid refresh token' });
  }
});

export default router; 