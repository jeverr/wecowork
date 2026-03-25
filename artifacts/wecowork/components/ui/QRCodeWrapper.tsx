import React from "react";
import { View, Text } from "react-native";

export default function QRCodeWrapper({ value, size }: { value: string; size: number }) {
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center", backgroundColor: "#F3F4F6", borderRadius: 8 }}>
      <Text style={{ fontSize: 11, color: "#6B7280", textAlign: "center", padding: 8 }}>QR kode{"\n"}(kun på mobil)</Text>
    </View>
  );
}
