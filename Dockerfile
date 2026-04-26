FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --production

COPY . .

# Seed copies — kept outside the volume mount path so they survive
RUN mkdir -p /app/data-seed && \
    cp /app/data/referees.json /app/data-seed/referees.json && \
    cp /app/data/discipline.json /app/data-seed/discipline.json

RUN chmod +x /app/entrypoint.sh

EXPOSE 3001

CMD ["/app/entrypoint.sh"]
