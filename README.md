# CyberAw3h

CyberAw3h is a cybersecurity awareness SaaS platform for training, phishing simulations, quizzes, game-based learning, and tenant administration.

The main application lives in [`CyberAwe-SaaS`](CyberAwe-SaaS/).

## Quick Start

```powershell
cd CyberAwe-SaaS
docker compose --profile app up -d --build
```

## Documentation

- [`CyberAwe-SaaS/README.md`](CyberAwe-SaaS/README.md)
- [`CyberAwe-SaaS/docs/SRS.md`](CyberAwe-SaaS/docs/SRS.md)
- [`CyberAwe-SaaS/docs/system-design.md`](CyberAwe-SaaS/docs/system-design.md)
- [`CyberAwe-SaaS/docs/database-design.md`](CyberAwe-SaaS/docs/database-design.md)

## CI/CD

GitLab CI is configured in [`.gitlab-ci.yml`](.gitlab-ci.yml). The pipeline runs application verification plus GitLab SAST and Secret Detection checks.
