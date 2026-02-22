export interface SafeUser {
  id: string;
  username: string;
  fullName: string;
  mobileNo: string;
  email: string;
  emailVerified: boolean;
  profession: string | null;
  profilePhoto: string;
  createdAt: Date;
  updatedAt: Date;
}

export type DoubleSafeUser = Omit<SafeUser, 'mobileNo' | 'email'>;