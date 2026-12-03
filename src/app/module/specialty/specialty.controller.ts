import { Request, Response } from "express";
import { specialtyService } from "./specialty.service";

const createSpecialty = async (req: Request, res: Response) => {
  try {
    const payload = req.body;
    const result = await specialtyService.createSpecialty(payload);
    res.status(201).json({
      success: true,
      message: "Specialty created successfully",
      data: result,
    });
  } catch (error: any) {
    console.error("Error creating specialty:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create specialty",
      error: error.message,
    });
  }
};

const getAllSpecialty = async (req: Request, res: Response) => {
  try {
    const specialties = await specialtyService.getAllSpecialty();
    res.status(200).json({
      success: true,
      message: "Specialties retrieved successfully",
      data: specialties,
    });
  } catch (error: any) {
    console.error("Error retrieving specialties:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve specialties",
      error: error.message,
    });
  }
};

const deleteSpecialty = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await specialtyService.deleteSpecialty(id as string);
    res.status(200).json({
      success: true,
      message: "Specialty deleted successfully",
      data: result,
    });
  } catch (error) {
    console.error("Error deleting specialty:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete specialty",
    });
  }
};

export const SpecialtyController = {
  createSpecialty,
  getAllSpecialty,
  deleteSpecialty,
};
