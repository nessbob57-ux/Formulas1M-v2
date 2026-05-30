CREATE TABLE IF NOT EXISTS autonomousSearches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  userId INT NOT NULL,
  status ENUM('running','paused','completed') DEFAULT 'running',
  limitValue INT DEFAULT 1000000,
  totalFormulasGenerated INT DEFAULT 0,
  bestFormula VARCHAR(255),
  bestSequence INT DEFAULT 0,
  bestScore INT DEFAULT 0,
  failureThreshold INT DEFAULT 3,
  focusFormula VARCHAR(255),
  focusSequence INT DEFAULT 0,
  focusFailures INT DEFAULT 0,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_updated (userId, updatedAt)
);

CREATE TABLE IF NOT EXISTS autonomousResults (
  id INT AUTO_INCREMENT PRIMARY KEY,
  searchId INT NOT NULL,
  formula VARCHAR(255) NOT NULL,
  normalizedFormula VARCHAR(255) NOT NULL,
  maxSequence INT NOT NULL,
  failedAt INT,
  failedDivisor INT,
  score INT,
  tier VARCHAR(20),
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_formula_per_search (searchId, normalizedFormula),
  INDEX idx_best (searchId, maxSequence DESC),
  FOREIGN KEY (searchId) REFERENCES autonomousSearches(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  searchId INT NOT NULL,
  level ENUM('INFO','SUCCESS','WARNING','ERROR','DEBUG') DEFAULT 'INFO',
  message TEXT NOT NULL,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_logs (searchId, createdAt),
  FOREIGN KEY (searchId) REFERENCES autonomousSearches(id) ON DELETE CASCADE
);
