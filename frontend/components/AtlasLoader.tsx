"use client";
import dynamic from "next/dynamic";
export default dynamic(() => import("./Atlas"), {
  ssr: false,
  loading: () => <div className="skeleton" style={{ height: "70vh" }} />,
});
