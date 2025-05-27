FROM node:18-slim

WORKDIR /app

COPY package*.json ./

RUN npm install && npm rebuild esbuild

COPY . .

RUN chmod +x node_modules/@esbuild/linux-x64/bin/esbuild

EXPOSE 3000

CMD ["npm", "run", "dev"]