import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import {
  createDeliverySlotSchema,
  listDeliverySlotsSchema,
  updateDeliverySlotSchema,
} from "./delivery-slot.interface";
import { DeliverySlotService } from "./delivery-slot.service";

const listSlots = catchAsync(async (req: Request, res: Response) => {
  const query = listDeliverySlotsSchema.parse(req.query);
  const result = await DeliverySlotService.listSlots(query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Delivery slots fetched successfully",
    data: result,
  });
});

const listAllSlotsForAdmin = catchAsync(
  async (req: Request, res: Response) => {
    const query = listDeliverySlotsSchema.parse(req.query);
    const result = await DeliverySlotService.listSlots({
      ...query,
      includeInactive: true,
    });

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Delivery slots fetched successfully",
      data: result,
    });
  },
);

const createSlot = catchAsync(async (req: Request, res: Response) => {
  const payload = createDeliverySlotSchema.parse(req.body);
  const result = await DeliverySlotService.createSlot(payload);

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Delivery slot created successfully",
    data: result,
  });
});

const updateSlot = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = updateDeliverySlotSchema.parse(req.body);
  const result = await DeliverySlotService.updateSlot(
    id as string,
    payload,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Delivery slot updated successfully",
    data: result,
  });
});

const deactivateSlot = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await DeliverySlotService.deactivateSlot(id as string);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Delivery slot deactivated successfully",
    data: result,
  });
});

export const DeliverySlotController = {
  listSlots,
  listAllSlotsForAdmin,
  createSlot,
  updateSlot,
  deactivateSlot,
};
