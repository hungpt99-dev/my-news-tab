import { describe, expect, it } from "vitest";
import { parseFeedXml, stripSourceSuffix, toIsoDate } from "./rss";
import { parseGoogleNewsXml } from "./googleNews";

describe("parseFeedXml", () => {
  it("parses RSS items with CDATA, entities and description HTML", () => {
    const xml = `<rss version="2.0"><channel>
      <item>
        <title><![CDATA[AI rules & <b>policy</b>]]></title>
        <link>https://example.com/a?utm_source=x</link>
        <source>Example News</source>
        <pubDate>Mon, 01 Jan 2027 10:00:00 GMT</pubDate>
        <description><![CDATA[<p>Hello &amp; <b>world</b></p>]]></description>
      </item>
      <item><title></title><link>https://example.com/empty</link></item>
    </channel></rss>`;
    const articles = parseFeedXml(xml, "Fallback");
    expect(articles).toHaveLength(1);
    expect(articles[0]).toMatchObject({
      title: "AI rules & policy",
      url: "https://example.com/a?utm_source=x",
      source: "Example News",
      publishedAt: "2027-01-01T10:00:00.000Z",
      description: "Hello & world",
    });
  });

  it("uses the fallback source and empty date when missing or invalid", () => {
    const xml = `<rss><channel><item><title>Story</title><link>https://example.com/s</link><pubDate>not a date</pubDate></item></channel></rss>`;
    const [article] = parseFeedXml(xml, "Direct Feed");
    expect(article.source).toBe("Direct Feed");
    expect(article.publishedAt).toBe("");
    expect(article.description).toBeUndefined();
  });

  it("parses Atom entries with href links and published dates", () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <title>Atom story</title>
        <link rel="alternate" href="https://example.org/atom-story"/>
        <published>2027-01-02T08:30:00Z</published>
        <summary>Short summary</summary>
      </entry>
    </feed>`;
    const [article] = parseFeedXml(xml, "Atom Feed");
    expect(article.title).toBe("Atom story");
    expect(article.url).toBe("https://example.org/atom-story");
    expect(article.publishedAt).toBe("2027-01-02T08:30:00.000Z");
    expect(article.description).toBe("Short summary");
  });

  it("drops items whose link is not an http(s) URL", () => {
    const xml = `<rss><channel>
      <item><title>Script link</title><link>javascript:alert(1)</link></item>
      <item><title>Relative link</title><link>/story</link></item>
      <item><title>No link</title></item>
      <item><title>Good link</title><link>https://example.com/good</link></item>
    </channel></rss>`;
    const articles = parseFeedXml(xml, "Direct");
    expect(articles.map((a) => a.url)).toEqual(["https://example.com/good"]);
  });

  it("returns [] for malformed XML and empty input", () => {
    expect(parseFeedXml("<rss><channel><item>", "X")).toEqual([]);
    expect(parseFeedXml("", "X")).toEqual([]);
    expect(parseFeedXml("   ", "X")).toEqual([]);
  });
});

describe("feed image parsing", () => {
  const xml = `<?xml version="1.0"?><rss version="2.0"
    xmlns:media="http://search.yahoo.com/mrss/"
    xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
    <item>
      <title>Media content image</title>
      <link>https://example.com/a</link>
      <media:content url="https://cdn.example.com/a.jpg" medium="image" width="1200" height="800"/>
      <media:thumbnail url="https://cdn.example.com/thumb.jpg"/>
    </item>
    <item>
      <title>Thumbnail fallback</title>
      <link>https://example.com/b</link>
      <media:content url="http://cdn.example.com/http.jpg" medium="image"/>
      <media:thumbnail url="https://cdn.example.com/thumb-only.jpg"/>
    </item>
    <item>
      <title>Encoded HTML image</title>
      <link>https://example.com/c</link>
      <enclosure url="https://cdn.example.com/clip.mp3" type="audio/mpeg"/>
      <content:encoded><![CDATA[<p>Hello <img src="https://cdn.example.com/first.webp" width="640" height="360"></p>]]></content:encoded>
    </item>
    <item>
      <title>Description text with content image</title>
      <link>https://example.com/content-image</link>
      <description>Plain description without an image</description>
      <content:encoded><![CDATA[<p>Body</p><img src="https://cdn.example.com/body.jpg"/>]]></content:encoded>
    </item>
    <item>
      <title>Tracking pixel rejected</title>
      <link>https://example.com/d</link>
      <description><![CDATA[<img src="https://cdn.example.com/pixel.gif" width="1" height="1">]]></description>
    </item>
    <item>
      <title>Http image rejected</title>
      <link>https://example.com/e</link>
      <enclosure url="http://cdn.example.com/http.jpg" type="image/jpeg"/>
      <description><![CDATA[<img src="http://cdn.example.com/http.jpg">]]></description>
    </item>
  </channel></rss>`;

  it("parses media:content, media:thumbnail and embedded HTML images with HTTPS only", () => {
    const articles = parseFeedXml(xml, "Feed");
    expect(articles.find((a) => a.url === "https://example.com/a")?.imageUrl).toBe(
      "https://cdn.example.com/a.jpg",
    );
    expect(articles.find((a) => a.url === "https://example.com/b")?.imageUrl).toBe(
      "https://cdn.example.com/thumb-only.jpg",
    );
    expect(articles.find((a) => a.url === "https://example.com/c")?.imageUrl).toBe(
      "https://cdn.example.com/first.webp",
    );
    expect(articles.find((a) => a.url === "https://example.com/content-image")?.imageUrl).toBe(
      "https://cdn.example.com/body.jpg",
    );
    expect(articles.find((a) => a.url === "https://example.com/d")?.imageUrl).toBeUndefined();
    expect(articles.find((a) => a.url === "https://example.com/e")?.imageUrl).toBeUndefined();
  });
});

describe("Google News parsing", () => {
  it("strips the trailing publisher suffix from titles", () => {
    const xml = `<rss><channel><item>
      <title>Big story - VnExpress</title>
      <link>https://news.google.com/rss/articles/abc</link>
      <source>VnExpress</source>
      <pubDate>Fri, 01 Jan 2027 09:00:00 GMT</pubDate>
    </item></channel></rss>`;
    const [article] = parseGoogleNewsXml(xml);
    expect(article.title).toBe("Big story");
    expect(article.source).toBe("VnExpress");
  });

  it("keeps titles that do not end with the source suffix", () => {
    expect(stripSourceSuffix("Story - Other", "VnExpress")).toBe("Story - Other");
    expect(stripSourceSuffix("Story - VnExpress", "VnExpress")).toBe("Story");
  });

  it("normalizes dates or returns empty", () => {
    expect(toIsoDate("2027-01-02T00:00:00Z")).toBe("2027-01-02T00:00:00.000Z");
    expect(toIsoDate("garbage")).toBe("");
    expect(toIsoDate(null)).toBe("");
  });
});
