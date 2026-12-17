FROM node:22-alpine

WORKDIR /app

COPY biometric-service ./biometric-service
COPY backend/package*.json ./backend/
RUN cd backend && npm ci --omit=dev

COPY backend ./backend

WORKDIR /app/backend
EXPOSE 5000
CMD ["npm", "start"]
