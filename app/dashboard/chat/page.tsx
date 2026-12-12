"use client"

import { Suspense } from "react"
import { ChatScreen } from "@/components/app/chat/ChatScreen"

export default function ChatPage() {
  return (
    <Suspense fallback={null}>
      <ChatScreen />
    </Suspense>
  )
}
