import React from "react";
import QRCode from "react-native-qrcode-svg";

export default function QRCodeWrapper({ value, size }: { value: string; size: number }) {
  return <QRCode value={value} size={size} color="#1A2744" backgroundColor="#FFFFFF" />;
}
