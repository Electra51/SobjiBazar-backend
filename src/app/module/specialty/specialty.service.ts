import { specialty } from "../../../generated/prisma/client";
import { prisma } from "../../lib/prisma";

const createSpecialty = async (payload: specialty): Promise<specialty> => {
  try {
    const specialty = await prisma.specialty.create({
      data: payload,
    });
    return specialty;
  } catch (error) {
    console.error("Error creating specialty:", error);
    throw error;
  }
};

const getAllSpecialty = async (): Promise<specialty[]> => {
  try {
    const specialties = await prisma.specialty.findMany();
    return specialties;
  } catch (error) {
    console.error("Error retrieving specialties:", error);
    throw error;
  }
};

const deleteSpecialty = async (id: string): Promise<specialty> => {
  try {
    const specialty = await prisma.specialty.delete({
      where: { id },
    });
    return specialty;
  } catch (error) {
    console.error("Error deleting specialty:", error);
    throw error;
  }
};

export const specialtyService = {
  createSpecialty,
  getAllSpecialty,
  deleteSpecialty,
};
