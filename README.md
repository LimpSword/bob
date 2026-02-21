# Bill or Bob

## How to run?

```
export GITHUB_TOKEN="token"
export GITHUB_REPO="LimpSword/example-app"
export ANTHROPIC_API_KEY="your_api_key_here"
```

python3 -m venv bobvenv
source bobvenv/bin/activate
pip install -r requirements.txt
uvicorn app:app --reload