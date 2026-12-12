# WhatsApp Administrative Assistant (2023)

I built this pilot to make it easier to get help with everyday paperwork from a phone. You could send a question or a photo of a document over WhatsApp to get an explanation, a translation, or help drafting a reply.

I used GPT-3.5 for replies and started with Tesseract, an open-source OCR engine, before switching to Google Cloud Vision. The pilot went live on AWS Lambda and API Gateway in October 2023 and ran for a few weeks. It was my starting point for building applications with AI.

## How it works

1. Meta delivers WhatsApp events to `/webhook`. The GET handler verifies webhook setup and the POST handler checks the signature on each event.
2. The bot takes the incoming text or downloads the photo through the WhatsApp Cloud API and extracts text with Google Cloud Vision.
3. OpenAI generates a reply from the current message. The bot sends it back through the WhatsApp Cloud API.

## Configuration

Use Node.js 22 or later. Run `npm ci` to install dependencies and `npm run check` to check the source. Configure the variables listed in `.env.example` in your runtime. Use a Meta Graph API version supported by your app and an OpenAI model available to your account that supports Chat Completions.

The Lambda entry points are `webhook-get.handler` and `webhook-post.handler`. Route `GET /webhook` and `POST /webhook` to them using API Gateway proxy integrations. Preserve the request body so Lambda can verify Meta’s signature. Configure Google Cloud Vision with [Application Default Credentials](https://cloud.google.com/docs/authentication/application-default-credentials). Keep local credentials outside the project folder.

## About this edition

The recovered deployment used Express and serverless-http. This edition uses native Lambda events so it can check the original request body directly. It removes credential files, request logs, and conversation history shared across users. It also downloads photos with Meta authentication before OCR and supports images without captions. The original deployed functions were the POST v94 and GET v92 code packages.

This is a synchronous prototype. Each reply uses the current message only. Text from WhatsApp is sent to OpenAI, and photos are sent to Google Cloud Vision for OCR. The example uses no persistent queue or webhook deduplication.
