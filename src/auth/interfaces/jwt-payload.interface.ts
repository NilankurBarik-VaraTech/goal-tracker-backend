export interface JwtPayload {
  sub: string;   // user UUID (primary key)
  username: string;
}