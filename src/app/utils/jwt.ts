import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";

const createToken = (
  payload: JwtPayload,
  secret: string,
  { expiresIn }: SignOptions,
) => {
  const token = jwt.sign(payload, secret, { expiresIn });
  return token;
};

const verifyToken = (token: string, secret: string) => {
  try {
    const decoded = jwt.verify(token, secret) as JwtPayload;
    return { success: true, data: decoded };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "Invalid token",
      error,
    };
  }
};

const decodeToken = (token: string) => {
  try {
    return jwt.decode(token, { complete: true });
  } catch {
    throw new Error("Invalid token");
  }
};

export const jwtUtils = { createToken, decodeToken, verifyToken };
