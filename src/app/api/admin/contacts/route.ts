import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import {
  forbiddenResponse,
  getAuthenticatedUser,
  isUserAdmin,
  unauthorizedResponse,
} from "@/lib/auth";
import Contact from "@/models/Contact";

export async function GET() {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();
  if (!(await isUserAdmin(authUser.userId))) return forbiddenResponse();

  try {
    await dbConnect();
    const contacts = await Contact.find().sort({ createdAt: -1 }).lean();

    return NextResponse.json({
      contacts: contacts.map((c) => ({
        id: String(c._id),
        name: c.name,
        email: c.email,
        subject: c.subject,
        message: c.message,
        createdAt: c.createdAt,
      })),
    });
  } catch (error) {
    console.error("GET /api/admin/contacts error:", error);
    return NextResponse.json(
      { error: "Failed to fetch contact inquiries" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();
  if (!(await isUserAdmin(authUser.userId))) return forbiddenResponse();

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Valid contact ID is required" }, { status: 400 });
  }

  try {
    await dbConnect();
    const deleted = await Contact.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: "Inquiry not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/admin/contacts error:", error);
    return NextResponse.json(
      { error: "Failed to delete contact inquiry" },
      { status: 500 }
    );
  }
}
