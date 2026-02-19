export interface SafeUser {
  id: string;
  username: string;
  fullName: string;
  mobileNo: string;
  email: string;
  profession: string | null;
  createdAt: Date;
  updatedAt: Date;
}