# Stage 1: Build the frontend (React/Vite)
FROM node:20-alpine AS frontend-build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: Build the backend (Spring Boot)
FROM maven:3.9.6-eclipse-temurin-17 AS backend-build
WORKDIR /backend
# Copy the pom.xml first to cache dependencies
COPY backend/pom.xml .
RUN mvn -B -q dependency:go-offline
# Copy source and frontend dist
COPY backend/src ./src
COPY --from=frontend-build /app/dist ./src/main/resources/static
# Build the jar
RUN mvn -B -q clean package -DskipTests

# Stage 3: Runtime (JDK + Python + Node are needed by the code runner)
FROM eclipse-temurin:17-jdk
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 nodejs \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --create-home app
WORKDIR /app
COPY --from=backend-build /backend/target/*.jar app.jar
USER app
EXPOSE 8080
ENTRYPOINT ["java","-jar","app.jar"]
