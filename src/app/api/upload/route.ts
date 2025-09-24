import { NextRequest, NextResponse } from "next/server";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";

const PresignSchema = z.object({
  key: z.string().min(3),
  contentType: z.string().min(3),
});

function getS3() {
  const region = process.env.AWS_REGION;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;

  if (!region || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Missing AWS credentials. Please set AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY."
    );
  }
  return new S3Client({ region, credentials: { accessKeyId, secretAccessKey } });
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const bucket = process.env.S3_BUCKET;
    if (!bucket) {
      return NextResponse.json({ error: "S3_BUCKET is not configured" }, { status: 500 });
    }

    const body = await request.json();
    const parsed = PresignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid body", details: parsed.error.flatten() }, { status: 400 });
    }

    // Namespace uploads per user
    const key = `users/${user.id}/${parsed.data.key}`;

    const s3 = getS3();

    const putCmd = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: parsed.data.contentType,
      Metadata: {
        uploadedBy: String(user.id),
      },
    });

    const uploadUrl = await getSignedUrl(s3, putCmd, { expiresIn: 60 * 5 }); // 5 minutes

    // Also provide a temporary GET URL to read back right after upload (optional)
    const getCmd = new GetObjectCommand({ Bucket: bucket, Key: key });
    const viewUrl = await getSignedUrl(s3, getCmd, { expiresIn: 60 * 10 }); // 10 minutes

    return NextResponse.json({ uploadUrl, viewUrl, key, bucket });
  } catch (err: any) {
    console.error("Presign error:", err);
    return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const bucket = process.env.S3_BUCKET;
    if (!bucket) {
      return NextResponse.json({ error: "S3_BUCKET is not configured" }, { status: 500 });
    }

    const key = request.nextUrl.searchParams.get("key");
    if (!key) return NextResponse.json({ error: "key is required" }, { status: 400 });

    const namespacedKey = key.startsWith(`users/${user.id}/`) ? key : `users/${user.id}/${key}`;

    const s3 = getS3();
    const getCmd = new GetObjectCommand({ Bucket: bucket, Key: namespacedKey });
    const url = await getSignedUrl(s3, getCmd, { expiresIn: 60 * 10 });
    return NextResponse.json({ url, bucket, key: namespacedKey });
  } catch (err: any) {
    console.error("GET presign error:", err);
    return NextResponse.json({ error: err.message || "Internal error" }, { status: 500 });
  }
}