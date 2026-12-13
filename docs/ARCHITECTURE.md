# System Architecture — AI-Powered WhatsApp Automation System

## Overview

The platform is an independent, full-stack conversational automation system combining:
- **React + TypeScript + Tailwind CSS Frontend**: Pastel glassmorphic SaaS UI with Web Speech API (STT + TTS), MediaRecorder audio sample capture, and interactive Recharts analytics across 10 functional pages.
- **FastAPI + Python Backend**: Asynchronous REST API layer with modular NLP extraction, multilingual language detection (`en`, `hi`, `ta`), Google Gemini LLM integration (`google-genai`), configurable lead qualification scoring, and WhatsApp workflow orchestration.
- **MongoDB Database**: Persistent storage for customers, calls, multi-turn conversations, qualification rules, WhatsApp enquiries, executable test scenarios, and system settings.

## Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Frontend (React + TypeScript + Tailwind CSS)"]
        UI["10-Page SaaS Dashboard & Animated Canvas"]
        STT["Web Speech STT & MediaRecorder"]
        TTS["Web Speech TTS (EN / HI / TA)"]
        UI --> STT
        UI --> TTS
    end

    subgraph Backend["FastAPI Backend (Python Async)"]
        API["REST Routers (/api/voice, /api/whatsapp, /api/customers, ...)"]
        Engine["Intelligent Conversation Engine"]
        Lang["Language Detection & Switching"]
        Extract["Entity, Contradiction & Pivot Extractor"]
        Qual["Configurable Lead Qualification Engine"]
        LLM["Gemini LLM Client + Contextual Fallback"]
        WA["WhatsApp Workflow Service (Simulation / Cloud API)"]

        API --> Engine
        Engine --> Lang
        Engine --> Extract
        Engine --> Qual
        Engine --> LLM
        API --> WA
    end

    subgraph Data["MongoDB (ai_whatsapp_automation)"]
        C1[("customers")]
        C2[("calls")]
        C3[("conversations")]
        C4[("qualification_rules")]
        C5[("whatsapp_enquiries")]
        C6[("test_scenarios")]
        C7[("system_settings")]
    end

    UI <-->|"HTTP / JSON + Audio FormData"| API
    Engine <-->|"Motor Async Driver"| Data
    WA <-->|"Motor Async Driver"| Data
```
