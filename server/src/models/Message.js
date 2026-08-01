import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    messageId: { type: String, required: true, unique: true, index: true },
    roomId: { type: String, required: true, index: true },
    senderId: { type: String, required: true },
    senderName: { type: String, default: "" },
    content: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    messageType: { type: String, enum: ["chat", "system"], default: "chat" },
  },
  { versionKey: false }
);

messageSchema.index({ roomId: 1, timestamp: 1 });

export function toMessage(doc) {
  const d = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return {
    messageId: d.messageId,
    roomId: d.roomId,
    senderId: d.senderId ?? "",
    senderName: d.senderName ?? "",
    content: d.content ?? "",
    timestamp: d.timestamp ?? null,
    messageType: d.messageType ?? "chat",
  };
}

export const Message = mongoose.model("Message", messageSchema);
