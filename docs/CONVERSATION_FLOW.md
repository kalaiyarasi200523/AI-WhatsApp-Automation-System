# Conversation Flow Architecture

The Intelligent Conversation Engine handles real-world business calls rather than fixed scripts. Every customer utterance passes through language detection, entity extraction, memory comparison, qualification scoring, and contextual response generation.

```mermaid
flowchart TD
    Start(["Start Voice Call (Inbound / Outbound)"]) --> Lookup{"Returning Customer?"}
    Lookup -->|Yes| LoadMem["Load Prior Customer Profile & Summary"]
    Lookup -->|No| InitMem["Initialize Fresh ContextMemory"]
    LoadMem --> Greet["Generate Contextual Greeting (EN / HI / TA)"]
    InitMem --> Greet

    Greet --> Wait["Listen (Mic STT / Text Input) + Silence Timer"]
    Wait -->|"Silence >= Timeout"| Retry{"Retries <= Max?"}
    Retry -->|Yes| SilencePrompt["Send Localized Retry Prompt"] --> Wait
    Retry -->|No| FailSilence["End Call: failed (customer_unresponsive_silence)"]

    Wait -->|"STT Error"| STTRecovery{"STT Errors < 2?"}
    STTRecovery -->|Yes| AskRepeat["Ask to Repeat or Type Fallback"] --> Wait
    STTRecovery -->|No| FailSTT["End Call: failed (speech_recognition_failure)"]

    Wait -->|"Customer Speaks / Interrupts AI"| BargeIn["Stop TTS Immediately & Flag interrupted_ai"]
    BargeIn --> LangDetect["Detect Language (EN / HI / TA) & Mid-Call Switch"]
    LangDetect --> Extract["Extract Name, Requirement, Budget, Interest, Callback"]

    Extract --> CheckAdvanced{"Advanced Condition?"}
    CheckAdvanced -->|"Requirement Changed"| Pivot["Log Old Requirement & Ask Clarification"]
    CheckAdvanced -->|"Contradiction Detected"| Clarify["Pause Qualification & Ask Clarification"]
    CheckAdvanced -->|"Unrelated Question"| Redirect["Briefly Acknowledge & Steer Back to Scope"]
    CheckAdvanced -->|"Not Interested"| OptOut["Close Politely & Mark Unqualified"]
    CheckAdvanced -->|"Normal Flow"| Qualify["Evaluate Configurable Qualification Rules"]

    Pivot --> Qualify
    Clarify --> Reply
    Redirect --> Reply
    Qualify --> Reply["Generate Contextual Reply (Gemini / Fallback)"]
    Reply -->|LLM Error| FailAI["End Call: failed (ai_response_failure)"]
    Reply -->|Success| SyncDB["Update Customer, Call & Conversation in MongoDB"]
    SyncDB --> Wait
```
