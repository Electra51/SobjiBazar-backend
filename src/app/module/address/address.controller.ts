import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import {
  createAddressSchema,
  updateAddressSchema,
} from "./address.interface.js";
import { AddressService } from "./address.service.js";

const listAddresses = catchAsync(async (req: Request, res: Response) => {
  const result = await AddressService.listAddresses(req.user.userId);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Addresses fetched successfully",
    data: result,
  });
});

const getAddressById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await AddressService.getAddressById(
    req.user.userId,
    id as string,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Address fetched successfully",
    data: result,
  });
});

const createAddress = catchAsync(async (req: Request, res: Response) => {
  const payload = createAddressSchema.parse(req.body);
  const result = await AddressService.createAddress(req.user.userId, payload);

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Address created successfully",
    data: result,
  });
});

const updateAddress = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = updateAddressSchema.parse(req.body);
  const result = await AddressService.updateAddress(
    req.user.userId,
    id as string,
    payload,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Address updated successfully",
    data: result,
  });
});

const setDefaultAddress = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await AddressService.setDefaultAddress(
    req.user.userId,
    id as string,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Default address updated successfully",
    data: result,
  });
});

const deleteAddress = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await AddressService.deleteAddress(
    req.user.userId,
    id as string,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Address deleted successfully",
    data: result,
  });
});

export const AddressController = {
  listAddresses,
  getAddressById,
  createAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
};
