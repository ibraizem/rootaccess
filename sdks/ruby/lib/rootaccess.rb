# frozen_string_literal: true

require 'json'
require 'net/http'
require 'uri'

# RootAccess — Official Ruby SDK (WIP v0.1).
#
# 5 endpoints implémentés : search/scrape/crawl/answer/embed.
# Voir TS/Python/Rust/Go pour le pattern complet (14 restants).
module RootAccess
  VERSION = '0.1.0'
  DEFAULT_BASE_URL = 'https://api.rootaccess.io'
  USER_AGENT = "rootaccess-ruby/#{VERSION}"

  class Error < StandardError
    attr_reader :status, :body

    def initialize(status, body)
      @status = status
      @body = body
      super("RootAccess [#{status}]: #{body}")
    end
  end

  class Client
    def initialize(api_key, base_url: DEFAULT_BASE_URL, timeout_sec: 60)
      raise ArgumentError, 'api_key is required' if api_key.nil? || api_key.empty?
      @api_key = api_key
      @base_url = base_url.chomp('/')
      @timeout_sec = timeout_sec
    end

    def search(req)  ; post_json('/v1/search', req)  ; end
    def scrape(req)  ; post_json('/v1/scrape', req)  ; end
    def crawl(req)   ; post_json('/v1/crawl', req)   ; end
    def answer(req)  ; post_json('/v1/answer', req)  ; end
    def embed(req)   ; post_json('/v1/embed', req)   ; end

    private

    def post_json(path, body)
      uri = URI(@base_url + path)
      http = Net::HTTP.new(uri.host, uri.port)
      http.use_ssl = uri.scheme == 'https'
      http.read_timeout = @timeout_sec

      req = Net::HTTP::Post.new(uri.request_uri)
      req['Content-Type'] = 'application/json'
      req['Accept'] = 'application/json'
      req['User-Agent'] = USER_AGENT
      if @api_key.start_with?('eyJ')
        req['Authorization'] = "Bearer #{@api_key}"
      else
        req['X-API-Key'] = @api_key
      end
      req.body = JSON.generate(body)

      resp = http.request(req)
      code = resp.code.to_i
      raise Error.new(code, resp.body) unless (200..299).cover?(code)

      JSON.parse(resp.body)
    end
  end
end
