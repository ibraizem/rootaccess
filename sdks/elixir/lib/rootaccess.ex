defmodule RootAccess do
  @moduledoc """
  RootAccess — Official Elixir SDK (WIP v0.1).

  5 endpoints implémentés : `search/2`, `scrape/2`, `crawl/2`, `answer/2`, `embed/2`.
  Voir SDKs TS/Python/Rust/Go pour le pattern complet (14 restants).

      iex> {:ok, client} = RootAccess.new("sk-ra-...")
      iex> {:ok, result} = RootAccess.search(client, %{query: "hello", limit: 10})

  Built on `:httpc` (stdlib) — pas de dépendance externe.
  """

  @default_base_url "https://api.rootaccess.io"
  @user_agent "rootaccess-elixir/0.1.0"

  defstruct [:api_key, :base_url, :timeout_ms]

  @type t :: %__MODULE__{api_key: String.t(), base_url: String.t(), timeout_ms: integer()}

  @doc "Crée un client avec une clé API (sk-ra-...) ou JWT (eyJ...)."
  @spec new(String.t(), keyword()) :: {:ok, t()} | {:error, String.t()}
  def new(api_key, opts \\ []) do
    if api_key == nil or api_key == "" do
      {:error, "api_key is required"}
    else
      :inets.start()
      :ssl.start()
      {:ok,
       %__MODULE__{
         api_key: api_key,
         base_url: Keyword.get(opts, :base_url, @default_base_url) |> String.trim_trailing("/"),
         timeout_ms: Keyword.get(opts, :timeout_ms, 60_000)
       }}
    end
  end

  def search(client, req),  do: post_json(client, "/v1/search", req)
  def scrape(client, req),  do: post_json(client, "/v1/scrape", req)
  def crawl(client, req),   do: post_json(client, "/v1/crawl", req)
  def answer(client, req),  do: post_json(client, "/v1/answer", req)
  def embed(client, req),   do: post_json(client, "/v1/embed", req)

  defp post_json(client, path, body) do
    url = (client.base_url <> path) |> to_charlist()
    headers =
      [
        {~c"Accept", ~c"application/json"},
        {~c"User-Agent", to_charlist(@user_agent)}
      ] ++
        if String.starts_with?(client.api_key, "eyJ") do
          [{~c"Authorization", to_charlist("Bearer " <> client.api_key)}]
        else
          [{~c"X-API-Key", to_charlist(client.api_key)}]
        end

    payload = body |> json_encode!() |> to_charlist()
    request = {url, headers, ~c"application/json", payload}

    case :httpc.request(:post, request, [timeout: client.timeout_ms], []) do
      {:ok, {{_, status, _}, _resp_headers, resp_body}} when status >= 200 and status < 300 ->
        {:ok, json_decode!(to_string(resp_body))}

      {:ok, {{_, status, _}, _resp_headers, resp_body}} ->
        {:error, %{status: status, body: to_string(resp_body)}}

      {:error, reason} ->
        {:error, %{reason: inspect(reason)}}
    end
  end

  # Encoder/decoder minimal stdlib only (sans dep Jason). Pour un usage prod,
  # remplacer par {:jason, "~> 1.4"}.
  defp json_encode!(val) when is_map(val) do
    pairs =
      val
      |> Enum.map(fn {k, v} -> "\"#{to_string(k)}\":#{json_encode!(v)}" end)
      |> Enum.join(",")
    "{" <> pairs <> "}"
  end
  defp json_encode!(val) when is_list(val) do
    "[" <> Enum.map_join(val, ",", &json_encode!/1) <> "]"
  end
  defp json_encode!(val) when is_binary(val), do: ~s|"#{String.replace(val, "\"", "\\\"")}"|
  defp json_encode!(val) when is_number(val) or is_boolean(val) or is_nil(val), do: to_string(val || "null")
  defp json_encode!(val), do: ~s|"#{inspect(val)}"|

  defp json_decode!(text) do
    # Use erlang built-in json when available (OTP 27+), otherwise raise.
    if function_exported?(:json, :decode, 1) do
      apply(:json, :decode, [text])
    else
      raise "JSON decode requires OTP 27+ (:json) or replace with {:jason, \"~> 1.4\"}"
    end
  end
end
