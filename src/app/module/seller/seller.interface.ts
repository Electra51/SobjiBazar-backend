export interface IUpdateSellerPayload {
  seller?: {
    name: string;
    profilePhoto?: string;
    contactNumber?: string;
    address?: string;
    gender?: string;
  };
}
