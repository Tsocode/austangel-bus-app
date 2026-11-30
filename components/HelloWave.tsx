import { useEffect } from "react";
import { StyleSheet, Platform } from "react-native";
import { ThemedText } from "@/components/ThemedText";

export function HelloWave() {
  if (Platform.OS === "web") {
    return <ThemedText style={styles.text}>👋</ThemedText>;
  }
  return <AnimatedWave />;
}

function AnimatedWave() {
  const Animated = require("react-native-reanimated").default;
  const { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } = require("react-native-reanimated");

  const rotationAnimation = useSharedValue(0);

  useEffect(() => {
    rotationAnimation.set(withRepeat(
      withSequence(withTiming(25, { duration: 150 }), withTiming(0, { duration: 150 })),
      4
    ));
  }, [rotationAnimation, withRepeat, withSequence, withTiming]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotationAnimation.value}deg` }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <ThemedText style={styles.text}>👋</ThemedText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  text: {
    fontSize: 28,
    lineHeight: 32,
    marginTop: -6,
  },
});
