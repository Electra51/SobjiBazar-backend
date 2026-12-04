import { UserStatus } from "../../../generated/prisma/enums";
import { auth } from "../../lib/auth";
import { prisma } from "../../lib/prisma";

interface RegisterUserPayload {
  name: string;
  email: string;
  password: string;
}

interface LoginUserPayload {
  email: string;
  password: string;
}

const registerUser = async (payload: RegisterUserPayload) => {
  const { name, email, password } = payload;
  const data = await auth.api.signUpEmail({
    body: {
      name,
      email,
      password,
    },
  });

  if (!data.user) {
    throw new Error("User registration failed");
  }

  //transaction to create customer record in the database profile creation

  try {
    const customer = await prisma.$transaction(async (tx) => {
      const customerTx = await tx.customer.create({
        data: {
          userId: data.user.id,
          name: payload.name,
          email: payload.email,
        },
      });

      return customerTx;
    });

    return { ...data, customer };
  } catch (error) {
    console.log("transaction error: ", error);
    //missmatch data delete
    await prisma.user.delete({
      where: {
        id: data.user.id,
      },
    });
    throw error;
  }
};

const loginUser = async (payload: LoginUserPayload) => {
  const { email, password } = payload;

  const data = await auth.api.signInEmail({
    body: {
      email,
      password,
    },
  });

  //check if user exists and is active
  if (!data.user) {
    throw new Error("User login failed");
  }

  if (data.user.status === UserStatus.BLOCKED) {
    throw new Error("User is blocked. Please contact support.");
  }

  if (data.user.status === UserStatus.DELETED) {
    throw new Error("User account has been deleted.");
  }

  return data;
};

export const AuthService = {
  registerUser,
  loginUser,
};
