
# SIGMAgpt

### AI-Powered Conversational Chatbot

SIGMAgpt is a full-stack AI-powered conversational chatbot designed to provide an interactive and responsive AI chat experience. It uses the Groq API to generate AI responses and provides secure user authentication, persistent chat history, and a modern React-based interface.

---

## Features

- **User Authentication:** Secure registration and login using JWT authentication and password hashing.
- **AI-Powered Conversations:** Generate responses using the Groq API.
- **Streaming Responses:** Display AI responses progressively.
- **Chat History:** Save conversations and retrieve previous chats.
- **Chat Management:** Create, rename, pin, and delete conversations.
- **Edit and Regenerate:** Edit messages and regenerate AI responses.
- **Feedback System:** Like or dislike AI-generated responses.
- **Voice Input:** Convert speech into text using browser speech recognition.
- **Markdown Support:** Render formatted text, code blocks, and syntax highlighting.
- **Dark and Light Themes:** Switch between application themes.
- **Responsive Interface:** Modern interface with a collapsible sidebar.

---

## Tech Stack

### Frontend
- React 19
- Vite
- JavaScript
- CSS
- React Markdown
- React Syntax Highlighter
- Remark GFM

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose
- JSON Web Tokens (JWT)
- bcryptjs
- Groq SDK

### Development Tools
- Git and GitHub
- VS Code
- npm

---

## Project Structure

```text
SIGMAgpt/
│
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── .env.example
│   ├── package.json
│   └── server.js
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── MessageContent.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   └── package.json
│
├── .gitignore
└── README.md
```

---

## Application Architecture

```text
             USER
               |
               v
       REACT FRONTEND
               |
               v
        EXPRESS SERVER
               |
       +-------+-------+
       |               |
       v               v
   MONGODB          GROQ API
       |               |
       v               v
 User & Chat       AI Response
   Storage          Generation
       |               |
       +-------+-------+
               |
               v
       RESPONSE TO USER
```

---

## Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/shubhisaxena2205-afk/SIGMAgpt.git
cd SIGMAgpt
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file inside the backend directory using `.env.example` as a reference.

Configure the required environment variables.

Start the backend:

```bash
npm run dev
```

The backend runs on:

```text
http://localhost:5000
```

### 3. Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on the Vite development server, usually:

```text
http://localhost:5173
```

---

## Environment Variables

Create `backend/.env` and configure:

| Variable | Description |
|---|---|
| PORT | Backend server port |
| MONGODB_URI | MongoDB connection string |
| JWT_SECRET | Secret key for JWT authentication |
| FRONTEND_URL | Frontend application URL |
| GROQ_API_KEY | Groq API key |
| GROQ_MODEL | Groq model identifier |

**Important:** Never commit your actual `.env` file, API keys, database credentials, or JWT secrets to GitHub.

---


## API Documentation

Base URL:

```text
http://localhost:5000/api
```

### Authentication APIs

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/auth/register` | Register a new user | Public |
| POST | `/auth/login` | Authenticate user | Public |
| GET | `/auth/profile` | Get authenticated user profile | Protected |

### Chat APIs

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/chat` | Generate a new AI response | Protected |
| GET | `/chat/threads` | Retrieve all user conversations | Protected |
| GET | `/chat/:threadId` | Retrieve messages of a conversation | Protected |
| DELETE | `/chat/:threadId` | Delete a conversation | Protected |
| PATCH | `/chat/:threadId/rename` | Rename a conversation | Protected |
| PATCH | `/chat/:threadId/pin` | Pin or unpin a conversation | Protected |
| POST | `/chat/regenerate` | Regenerate the latest AI response | Protected |
| POST | `/chat/regenerate/:messageId` | Regenerate a specific AI response | Protected |
| POST | `/chat/edit-regenerate` | Edit a user message and regenerate response | Protected |
| PATCH | `/chat/feedback/:messageId` | Submit response feedback | Protected |

### Utility API

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/health` | Check backend server health | Public |

### Authentication

Protected endpoints require a valid JWT token in the request header:

```http
Authorization: Bearer YOUR_JWT_TOKEN
```

### Rate Limiting

- General API limit: 100 requests per 15 minutes.
- Authentication limit: 10 login/register requests per 15 minutes.

### Security

- JWT-based authentication.
- Protected API routes.
- Password hashing with bcryptjs.
- Helmet security headers.
- Configurable CORS policy.
- JSON request body limit of 10 KB.
- Environment-based secret management.


---

## Future Improvements

- Enhanced AI capabilities.
- Improved conversation management.
- Additional personalization features.
- Production deployment and performance optimization.

---

## Author

**Shubhi Saxena**

B.Tech CSE – Artificial Intelligence and Machine Learning

GitHub: [@shubhisaxena2205-afk](https://github.com/shubhisaxena2205-afk)

---

## License

This project is developed for educational and portfolio purposes.
## Screenshots

The following screenshots showcase the SIGMAgpt application interface and its features.

### AI Chat Interface

![AI Chat 1](screenshots/ai-chat1.png)

![AI Chat 2](screenshots/ai-chat2.png)

### Application Screenshots

![Screenshot 1](screenshots/Screenshot%202026-12-30%20125805.png)

![Screenshot 2](screenshots/Screenshot%202026-12-30%20130246.png)

![Screenshot 3](screenshots/Screenshot%202026-12-30%20130320.png)

![Screenshot 4](screenshots/Screenshot%202026-12-30%20134711.png)