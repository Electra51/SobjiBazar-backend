import { Gender } from "../../../generated/prisma/enums.js";

export interface ICreateSeller {
  password: string;
  seller: {
    name: string;
    email: string;
    contactNumber?: string;
    profilePhoto?: string;
    address?: string;
    role?: string;
    registrationNumber: string;
    gender: Gender;
  };
}
