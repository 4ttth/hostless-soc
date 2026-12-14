"use client";

import { motion } from "motion/react";
import type { ComponentProps } from "react";
import { fadeIn, listItem, slideUp, stagger } from "@/lib/motion";

type DivProps = ComponentProps<typeof motion.div>;

export function FadeIn(props: DivProps) {
  return <motion.div variants={fadeIn} initial="hidden" animate="show" {...props} />;
}

export function SlideUp(props: DivProps) {
  return <motion.div variants={slideUp} initial="hidden" animate="show" exit="exit" {...props} />;
}

export function StaggerList(props: ComponentProps<typeof motion.ul>) {
  return <motion.ul variants={stagger} initial="hidden" animate="show" {...props} />;
}

export function StaggerItem(props: ComponentProps<typeof motion.li>) {
  return <motion.li variants={listItem} {...props} />;
}
