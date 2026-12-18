import { connection } from "next/server";

export async function GET() {
  await connection();

  const rollNo =
    process.env.NEXT_PUBLIC_ROLL_NO?.trim() ||
    process.env.ROLL_NO?.trim() ||
    "SET_NEXT_PUBLIC_ROLL_NO";

  const commit =
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
    process.env.GIT_COMMIT_SHA?.slice(0, 7) ||
    "local";

  return Response.json(
    {
      roll_no: rollNo,
      problem: 2,
      commit,
    },
    { status: 200 }
  );
}
