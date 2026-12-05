import { Gender } from "../../../generated/prisma/enums";

export interface ICreateSeller {
  password: string;
  doctor: {
    name: string;
    email: string;
    contactNumber?: string;
    profilePhoto?: string;
    address?: string;
    registrationNumber: string;
    gender: Gender;
  };
}
