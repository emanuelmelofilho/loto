FROM node:20-alpine

WORKDIR /app

COPY package*.json ./

RUN npm install --omit=dev

RUN npm rebuild esbuild

COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]
