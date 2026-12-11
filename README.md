# MATHLAB Enterprise Edge v4

## 1-Click Deploy to Cloudflare Workers (Free Tier, Scale-Ready)
1. Upload this folder to a GitHub repository.
2. Open: `https://deploy.workers.cloudflare.com/?url=https://github.com/YOUR_USERNAME/YOUR_REPO`
3. Set `ADMIN_PASSWORD` and `JWT_SECRET` in Cloudflare Dashboard -> Workers & Pages -> `mathlab-enterprise` -> Settings -> Variables and Secrets.
4. (Recommended) In Cloudflare Dashboard -> D1 -> `mathlab-enterprise-db` -> Settings -> Enable **Read Replication** (free!).
5. (Recommended) Create a free **Cloudflare Turnstile** widget and add `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`.
