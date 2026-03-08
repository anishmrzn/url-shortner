# URL Shortener and Rate Limiter

This project is a high-performance URL shortener with a custom rate-limiting mechanism and an analytics dashboard.

## How to Run

1. Ensure you have Docker and Docker Compose installed.
2. Run the following command in the root folder:
   ```bash
   docker-compose up --build
   ```
3. The backend API will be available on port `5000` and the frontend UI on port `80`.

## API Documentation

### 1. Shorten URL
* **URL**: `/api/shorten`
* **Method**: `POST`
* **Description**: Accepts a long URL and returns a 6-character short alias.
* **Request Body**:
  ```json
  {
    "url": "https://www.example.com/a-very-long-article-link"
  }
  ```
* **Success Response (201 Created)**:
  ```json
  {
    "alias": "X7k9Pq",
    "short_url": "http://localhost:5000/X7k9Pq"
  }
  ```
* **Error Response (429 Too Many Requests)**:
  ```json
  {
    "error": "Too Many Requests",
    "retry_after_seconds": 24
  }
  ```

### 2. Redirect to Original URL
* **URL**: `/{alias}`
* **Method**: `GET`
* **Description**: Redirects the user to the original long URL.
* **Response (302 Found)**:
  *(Redirects browser to the original URL)*

### 3. Analytics Dashboard Data
* **URL**: `/api/analytics`
* **Method**: `GET`
* **Description**: Retrieves a list of all shortened URLs and their click data over the last 7 days.
* **Response (200 OK)**:
  ```json
  [
    {
      "alias": "X7k9Pq",
      "original_url": "https://www.example.com/a-very-long-article-link",
      "total_clicks": 145,
      "clicks_last_7_days": [10, 15, 20, 5, 30, 40, 25]
    }
  ]
  ```
