import React, { useEffect, useState } from "react";
import { Image, View, ActivityIndicator } from "react-native";
import QRCode from "qrcode";

export default function QRCodeWrapper({ value, size }: { value: string; size: number }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: { dark: "#1A2744", light: "#FFFFFF" },
    }).then(setDataUrl);
  }, [value, size]);

  if (!dataUrl) {
    return (
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color="#1A2744" />
      </View>
    );
  }

  return (
    <Image
      source={{ uri: dataUrl }}
      style={{ width: size, height: size }}
      resizeMode="contain"
    />
  );
}
